import { PaymentStatus } from "./entities/payment.entity";

/** Injection token for the active {@link PaymentProvider}. */
export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");

export interface CreatePaymentRequest {
  /** Our payment id; providers should echo it back (metadata / reference). */
  paymentId: string;
  /** Amount in major units (NOK), e.g. 299.5. Convert with {@link toMinorUnits} if needed. */
  amount: number;
  currency: string;
  description: string;
  /** Where a redirect-based provider sends the customer afterwards. */
  returnUrl: string;
  customer: {
    firstName: string;
    phoneNumber?: string;
  };
}

export interface ProviderPaymentState {
  status: PaymentStatus;
  failureReason?: string;
}

export interface CreatePaymentResult extends ProviderPaymentState {
  providerReference: string;
  /**
   * Set when the customer must finish on the provider's page (Stripe Checkout,
   * Vipps landing page). Unset when the result is already final.
   */
  redirectUrl?: string;
}

export interface PaymentWebhookEvent extends ProviderPaymentState {
  providerReference: string;
  /**
   * Our payment id, when the provider echoes it (Stripe metadata, Vipps
   * reference). Lets a webhook that beats the create call find its payment.
   */
  paymentId?: string;
}

export type WebhookHeaders = Record<string, string | string[] | undefined>;

/**
 * The seam between the booking flow and a payment provider. Shaped around the
 * create → redirect → webhook flow that both Stripe Checkout and Vipps ePayment use.
 */
export interface PaymentProvider {
  /** Stable name stored on each payment and used in the webhook URL. */
  readonly name: string;

  createPayment(request: CreatePaymentRequest): Promise<CreatePaymentResult>;

  /** Current state at the provider, used when the customer returns from a redirect. */
  getPayment(providerReference: string): Promise<ProviderPaymentState>;

  /** Refunds the whole payment, or `amount` (major units) of it. */
  refund(
    providerReference: string,
    amount?: number,
  ): Promise<ProviderPaymentState>;

  /**
   * Verifies the webhook signature and normalises the event.
   * Must throw (e.g. UnauthorizedException) when the signature is invalid.
   */
  parseWebhook(
    headers: WebhookHeaders,
    rawBody: Buffer,
  ): Promise<PaymentWebhookEvent>;
}

/** Converts a major-unit amount (299.5 NOK) to minor units (29950 øre). */
export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}
