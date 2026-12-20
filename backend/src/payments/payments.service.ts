import {
  BadGatewayException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { BookingsService } from "../bookings/bookings.service";
import { Booking, BookingStatus } from "../bookings/entities/booking.entity";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { StartPaymentDto } from "./dto/start-payment.dto";
import { PaymentResponseDto } from "./dto/payment-response.dto";
import { Payment, PaymentStatus } from "./entities/payment.entity";
import {
  CreatePaymentResult,
  PAYMENT_PROVIDER,
  PaymentProvider,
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
   */
  async startWalkInPayment(
    dto: StartPaymentDto,
    shop: ShopCode,
  ): Promise<PaymentResponseDto> {
    const booking = await this.bookingsService.createWalkIn(
      dto,
      shop,
      BookingStatus.AWAITING_PAYMENT,
    );

    const payment = await this.paymentRepository.save(
      this.paymentRepository.create({
        booking,
        provider: this.provider.name,
        amount: Number(booking.totalPrice),
        currency: "NOK",
        status: PaymentStatus.PENDING,
        providerReference: null,
        failureReason: null,
      }),
    );

    // Only a failure of the provider call marks the payment failed. Database
    // errors after the provider answered must not cancel a payment the
    // provider may already have captured, so they propagate untouched.
    let result: CreatePaymentResult;
    try {
      result = await this.provider.createPayment({
        paymentId: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        description: `${booking.service.name} – ${shop.shopName}`,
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
    await this.applyStatus(payment, result.status, result.failureReason);
    return PaymentResponseDto.fromEntity(payment, result.redirectUrl);
  }

  /**
   * Returns the payment, first asking the provider for news if it is still in
   * flight (e.g. the customer just came back from a redirect).
   */
  async getStatus(id: string): Promise<PaymentResponseDto> {
    const payment = await this.findOne(id);

    if (!isFinalPaymentStatus(payment.status) && payment.providerReference) {
      const state = await this.provider.getPayment(payment.providerReference);
      await this.applyStatus(payment, state.status, state.failureReason);
    }

    return PaymentResponseDto.fromEntity(payment);
  }

  async handleWebhook(
    providerName: string,
    headers: WebhookHeaders,
    rawBody: Buffer,
  ): Promise<void> {
    if (providerName !== this.provider.name) {
      throw new NotFoundException(`No webhook for provider "${providerName}"`);
    }

    const event = await this.provider.parseWebhook(headers, rawBody);
    const payment = await this.paymentRepository.findOne({
      where: { providerReference: event.providerReference, provider: providerName },
      relations: PAYMENT_RELATIONS,
    });
    if (!payment) {
      throw new NotFoundException("Unknown payment");
    }

    await this.applyStatus(payment, event.status, event.failureReason);
  }

  async findOne(id: string): Promise<Payment> {
    const payment = await this.paymentRepository.findOne({
      where: { id },
      relations: PAYMENT_RELATIONS,
    });
    if (!payment) {
      throw new NotFoundException(`Payment ${id} not found`);
    }
    return payment;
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
        { providerReference: payment.providerReference },
      );
      return;
    }

    const reason = failureReason ?? null;
    const booking = bookingTransitionFor(next);

    const applied = await this.paymentRepository.manager.transaction(async (manager) => {
      const paymentUpdate = await manager.getRepository(Payment).update(
        { id: payment.id, status: payment.status },
        { status: next, failureReason: reason, providerReference: payment.providerReference },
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
