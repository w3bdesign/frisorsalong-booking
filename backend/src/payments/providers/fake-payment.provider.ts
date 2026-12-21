import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { PaymentStatus } from "../entities/payment.entity";
import {
  CreatePaymentRequest,
  CreatePaymentResult,
  PaymentProvider,
  PaymentWebhookEvent,
  ProviderPaymentState,
  WebhookHeaders,
} from "../payment-provider.interface";

/** Any phone number ending in these digits is declined, so the failure path can be demoed. */
export const FAKE_DECLINE_PHONE_SUFFIX = "00000000";
export const FAKE_DECLINE_REASON = "Betalingen ble avvist (testmodus)";
export const FAKE_SIGNATURE_HEADER = "x-fake-signature";

interface FakePaymentRecord {
  status: PaymentStatus;
  amount: number;
}

/**
 * In-process payment provider for development and demos. Never touches the
 * network: payments succeed immediately unless the decline trigger is used.
 *
 * Webhooks are signed with HMAC-SHA256 over the raw body, the same pattern real
 * providers use, so the webhook path can be exercised end to end.
 */
export class FakePaymentProvider implements PaymentProvider {
  readonly name = "fake";

  private readonly payments = new Map<string, FakePaymentRecord>();

  constructor(private readonly webhookSecret: string) {}

  createPayment(request: CreatePaymentRequest): Promise<CreatePaymentResult> {
    return settle(() => this.create(request));
  }

  getPayment(providerReference: string): Promise<ProviderPaymentState> {
    return settle(() => ({ status: this.find(providerReference).status }));
  }

  refund(providerReference: string, amount?: number): Promise<ProviderPaymentState> {
    return settle(() => this.refundNow(providerReference, amount));
  }

  parseWebhook(headers: WebhookHeaders, rawBody: Buffer): Promise<PaymentWebhookEvent> {
    return settle(() => this.parse(headers, rawBody));
  }

  private create(request: CreatePaymentRequest): CreatePaymentResult {
    const providerReference = `fake_${randomUUID()}`;
    const digits = (request.customer.phoneNumber ?? "").replace(/\D/g, "");
    const declined = digits.endsWith(FAKE_DECLINE_PHONE_SUFFIX);
    const status = declined ? PaymentStatus.FAILED : PaymentStatus.CAPTURED;

    this.payments.set(providerReference, { status, amount: request.amount });

    return {
      providerReference,
      status,
      ...(declined ? { failureReason: FAKE_DECLINE_REASON } : {}),
    };
  }

  private refundNow(providerReference: string, amount?: number): ProviderPaymentState {
    const record = this.find(providerReference);
    if (record.status !== PaymentStatus.CAPTURED) {
      throw new BadRequestException("Bare gjennomførte betalinger kan refunderes");
    }
    if (amount !== undefined && (amount <= 0 || amount > record.amount)) {
      throw new BadRequestException("Ugyldig refusjonsbeløp");
    }
    record.status = PaymentStatus.REFUNDED;
    return { status: record.status };
  }

  private parse(headers: WebhookHeaders, rawBody: Buffer): PaymentWebhookEvent {
    const signature = headers[FAKE_SIGNATURE_HEADER];
    if (typeof signature !== "string" || !this.isValidSignature(signature, rawBody)) {
      throw new UnauthorizedException("Ugyldig webhook-signatur");
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody.toString("utf8"));
    } catch {
      throw new BadRequestException("Webhook-innholdet er ikke gyldig JSON");
    }

    if (!isFakeWebhookBody(body)) {
      throw new BadRequestException("Webhook-innholdet mangler felt");
    }

    const record = this.payments.get(body.providerReference);
    if (record) record.status = body.status;

    return {
      providerReference: body.providerReference,
      status: body.status,
      ...(body.paymentId ? { paymentId: body.paymentId } : {}),
      ...(body.failureReason ? { failureReason: body.failureReason } : {}),
    };
  }

  /** Signs a webhook body the way this provider expects; handy for tests and manual calls. */
  sign(rawBody: Buffer | string): string {
    return createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex");
  }

  private isValidSignature(signature: string, rawBody: Buffer): boolean {
    // Buffer.from(hex) silently stops at the first non-hex character, so check
    // the exact format first (SHA-256 = 64 hex characters).
    if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
    const expected = Buffer.from(this.sign(rawBody), "hex");
    const received = Buffer.from(signature, "hex");
    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    );
  }

  private find(providerReference: string): FakePaymentRecord {
    const record = this.payments.get(providerReference);
    if (!record) {
      throw new NotFoundException(`Ukjent betaling ${providerReference}`);
    }
    return record;
  }
}

/** Runs synchronous work, turning a throw into a rejected promise as the interface expects. */
function settle<T>(work: () => T): Promise<T> {
  try {
    return Promise.resolve(work());
  } catch (error) {
    return Promise.reject(
      error instanceof Error ? error : new Error("Fake payment provider failed", { cause: error }),
    );
  }
}

interface FakeWebhookBody {
  providerReference: string;
  paymentId?: string;
  status: PaymentStatus;
  failureReason?: string;
}

function isFakeWebhookBody(body: unknown): body is FakeWebhookBody {
  if (typeof body !== "object" || body === null) return false;
  const candidate = body as Record<string, unknown>;
  return (
    typeof candidate.providerReference === "string" &&
    Object.values(PaymentStatus).includes(candidate.status as PaymentStatus) &&
    (candidate.paymentId === undefined || typeof candidate.paymentId === "string") &&
    (candidate.failureReason === undefined ||
      typeof candidate.failureReason === "string")
  );
}
