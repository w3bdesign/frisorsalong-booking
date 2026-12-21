import {
  BadGatewayException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { isUUID } from "class-validator";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { In, QueryFailedError, Repository } from "typeorm";
import { BookingsService } from "../bookings/bookings.service";
import { Booking, BookingStatus } from "../bookings/entities/booking.entity";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { StartPaymentDto } from "./dto/start-payment.dto";
import { PaymentResponseDto } from "./dto/payment-response.dto";
import {
  PAYMENT_IDEMPOTENCY_KEY_INDEX,
  Payment,
  PaymentStatus,
} from "./entities/payment.entity";
import {
  CreatePaymentResult,
  PAYMENT_PROVIDER,
  PaymentProvider,
  PaymentWebhookEvent,
  WebhookHeaders,
} from "./payment-provider.interface";
import {
  bookingTransitionFor,
  canTransition,
  isFinalPaymentStatus,
} from "./payment-status";

export const PROVIDER_UNAVAILABLE_REASON = "Betalingsleverandøren svarte ikke";

function cancellationReasonFor(status: PaymentStatus): string {
  return status === PaymentStatus.REFUNDED
    ? "Betalingen ble refundert"
    : "Betalingen ble ikke fullført";
}
const PAYMENT_RELATIONS = { booking: { service: true, customer: true } };

/** True when `error` is Postgres rejecting a duplicate in the named unique index. */
function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown; constraint?: unknown };
  return driverError.code === "23505" && driverError.constraint === constraint;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    private readonly bookingsService: BookingsService,
    @Inject(PAYMENT_PROVIDER)
    private readonly provider: PaymentProvider,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Creates a walk-in booking that waits for payment, records a pending payment
   * for the service price, and hands it to the provider.
   *
   * The booking, its walk-in customer and the payment are inserted in one
   * transaction, so a failure leaves nothing behind. The provider is called
   * after the commit: a network call must not hold a database transaction open.
   *
   * With an `idempotencyKey`, a repeated request (a retry after a timeout, a
   * double click) returns the payment the first request created.
   */
  async startWalkInPayment(
    dto: StartPaymentDto,
    shop: ShopCode,
    idempotencyKey?: string,
  ): Promise<PaymentResponseDto> {
    if (idempotencyKey) {
      const existing = await this.findByIdempotencyKey(idempotencyKey);
      if (existing) return this.replay(existing, dto);
    }

    let payment: Payment;
    try {
      payment = await this.paymentRepository.manager.transaction(async (manager) => {
        const booking = await this.bookingsService.createWalkIn(
          dto,
          shop,
          BookingStatus.AWAITING_PAYMENT,
          manager,
        );
        const payments = manager.getRepository(Payment);
        return payments.save(
          payments.create({
            booking,
            provider: this.provider.name,
            // Postgres returns decimals as strings, whatever the entity's type says.
            // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-conversion
            amount: Number(booking.totalPrice),
            currency: "NOK",
            status: PaymentStatus.PENDING,
            providerReference: null,
            failureReason: null,
            redirectUrl: null,
            idempotencyKey: idempotencyKey ?? null,
          }),
        );
      });
    } catch (error) {
      // A concurrent request with the same key committed first; everything this
      // one inserted was rolled back, so answer with the other request's payment.
      if (idempotencyKey && isUniqueViolation(error, PAYMENT_IDEMPOTENCY_KEY_INDEX)) {
        const winner = await this.findByIdempotencyKey(idempotencyKey);
        if (winner) return this.replay(winner, dto);
      }
      throw error;
    }

    // Only a failure of the provider call marks the payment failed. Database
    // errors after the provider answered must not cancel a payment the
    // provider may already have captured, so they propagate untouched.
    let result: CreatePaymentResult;
    try {
      result = await this.provider.createPayment({
        paymentId: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        description: `${payment.booking.service.name} – ${shop.shopName}`,
        returnUrl: this.returnUrl(payment.id),
        customer: { firstName: dto.firstName, phoneNumber: dto.phoneNumber },
      });
    } catch (error) {
      this.logger.error(`Provider failed to create payment ${payment.id}`, error);
      await this.applyStatus(payment, PaymentStatus.FAILED, PROVIDER_UNAVAILABLE_REASON);
      if (error instanceof HttpException) throw error;
      throw new BadGatewayException("Kunne ikke starte betalingen");
    }

    payment.providerReference = result.providerReference;
    payment.redirectUrl = result.redirectUrl ?? null;
    await this.applyStatus(payment, result.status, result.failureReason);
    return PaymentResponseDto.fromEntity(payment);
  }

  /**
   * Returns the payment, first asking the provider for news if it is still in
   * flight (e.g. the customer just came back from a redirect).
   */
  async getStatus(id: string): Promise<PaymentResponseDto> {
    const payment = await this.findOne(id);
    await this.refresh(payment);
    return PaymentResponseDto.fromEntity(payment);
  }

  async handleWebhook(
    providerName: string,
    headers: WebhookHeaders,
    rawBody: Buffer,
  ): Promise<void> {
    if (providerName !== this.provider.name) {
      throw new NotFoundException(`Ingen webhook for betalingsleverandøren "${providerName}"`);
    }

    const event = await this.provider.parseWebhook(headers, rawBody);
    const payment = await this.findForWebhook(providerName, event);
    await this.applyStatus(payment, event.status, event.failureReason);
  }

  async findOne(id: string): Promise<Payment> {
    const payment = await this.paymentRepository.findOne({
      where: { id },
      relations: PAYMENT_RELATIONS,
    });
    if (!payment) {
      throw new NotFoundException(`Fant ikke betalingen ${id}`);
    }
    return payment;
  }

  /**
   * Finds the payment a webhook is about: by the provider's reference, or by
   * our own id when the provider echoes it. The id matters when the webhook
   * arrives before the provider's create call has returned and we have stored
   * its reference.
   */
  private async findForWebhook(
    provider: string,
    event: PaymentWebhookEvent,
  ): Promise<Payment> {
    const byReference = await this.paymentRepository.findOne({
      where: { providerReference: event.providerReference, provider },
      relations: PAYMENT_RELATIONS,
    });
    if (byReference) return byReference;

    const byId =
      event.paymentId && isUUID(event.paymentId)
        ? await this.paymentRepository.findOne({
            where: { id: event.paymentId, provider },
            relations: PAYMENT_RELATIONS,
          })
        : null;
    // A payment already tied to a different provider reference is not this one.
    if (!byId || (byId.providerReference ?? event.providerReference) !== event.providerReference) {
      throw new NotFoundException("Ukjent betaling");
    }
    byId.providerReference = event.providerReference;
    return byId;
  }

  private findByIdempotencyKey(idempotencyKey: string): Promise<Payment | null> {
    return this.paymentRepository.findOne({
      where: { idempotencyKey },
      relations: PAYMENT_RELATIONS,
    });
  }

  /** Answers a repeated request with the stored payment, if it really is the same request. */
  private async replay(payment: Payment, dto: StartPaymentDto): Promise<PaymentResponseDto> {
    const { booking } = payment;
    const sameRequest =
      booking.service.id === dto.serviceId &&
      booking.customer.firstName === dto.firstName &&
      (booking.customer.phoneNumber ?? null) === (dto.phoneNumber ?? null);
    if (!sameRequest) {
      throw new UnprocessableEntityException(
        "Idempotency-Key er allerede brukt for en annen betaling",
      );
    }
    await this.refresh(payment);
    return PaymentResponseDto.fromEntity(payment);
  }

  /** Asks the provider for news if the payment is still in flight (e.g. the customer just came back from a redirect). */
  private async refresh(payment: Payment): Promise<void> {
    if (!isFinalPaymentStatus(payment.status) && payment.providerReference) {
      const state = await this.provider.getPayment(payment.providerReference);
      await this.applyStatus(payment, state.status, state.failureReason);
    }
  }

  /** Latest payment for a booking (for the admin booking details), or null if it was not paid online. */
  async findLatestForBooking(bookingId: string): Promise<PaymentResponseDto | null> {
    const payment = await this.paymentRepository.findOne({
      where: { booking: { id: bookingId } },
      relations: PAYMENT_RELATIONS,
      order: { createdAt: "DESC" },
    });
    return payment ? PaymentResponseDto.fromEntity(payment) : null;
  }

  /**
   * Moves the payment (and its booking) to `next`. Same-status and disallowed
   * transitions are no-ops, so repeated or late webhooks are harmless.
   *
   * Both updates are compare-and-set on the current status and run in one
   * transaction: when a webhook and a status poll race, only one applies the
   * transition, and a booking that staff already changed is left alone.
   */
  private async applyStatus(
    payment: Payment,
    next: PaymentStatus,
    failureReason?: string,
  ): Promise<void> {
    if (payment.status === next || !canTransition(payment.status, next)) {
      if (payment.status !== next) {
        this.logger.warn(
          `Ignoring payment ${payment.id} transition ${payment.status} → ${next}`,
        );
      }
      await this.paymentRepository.update(
        { id: payment.id },
        { providerReference: payment.providerReference, redirectUrl: payment.redirectUrl },
      );
      return;
    }

    const reason = failureReason ?? null;
    const booking = bookingTransitionFor(next);

    const applied = await this.paymentRepository.manager.transaction(async (manager) => {
      const paymentUpdate = await manager.getRepository(Payment).update(
        { id: payment.id, status: payment.status },
        {
          status: next,
          failureReason: reason,
          providerReference: payment.providerReference,
          redirectUrl: payment.redirectUrl,
        },
      );
      if (!paymentUpdate.affected) return false;

      if (booking) {
        const bookingChanges: Partial<Booking> =
          booking.to === BookingStatus.CANCELLED
            ? {
                status: booking.to,
                cancelledAt: new Date(),
                cancellationReason: failureReason ?? cancellationReasonFor(next),
              }
            : { status: booking.to };
        const bookingUpdate = await manager.getRepository(Booking).update(
          { id: payment.booking.id, status: In([...booking.from]) },
          bookingChanges,
        );
        if (bookingUpdate.affected) {
          Object.assign(payment.booking, bookingChanges);
        } else {
          this.logger.warn(
            `Payment ${payment.id} is ${next} but booking ${payment.booking.id} was already ${payment.booking.status}; left unchanged, review manually`,
          );
        }
      }
      return true;
    });

    if (!applied) {
      // Another request moved it first; report what is stored now.
      const current = await this.findOne(payment.id);
      payment.status = current.status;
      payment.failureReason = current.failureReason;
      payment.booking = current.booking;
      return;
    }

    payment.status = next;
    payment.failureReason = reason;
  }

  private returnUrl(paymentId: string): string {
    const appUrl = this.configService.get<string>("PUBLIC_APP_URL") ?? "http://localhost:5173";
    return `${appUrl.replace(/\/$/, "")}/payment/return?paymentId=${paymentId}`;
  }
}
