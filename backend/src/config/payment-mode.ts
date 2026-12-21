import { CanActivate, Injectable, NotFoundException, Type, mixin } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/**
 * How walk-in customers pay:
 * - `in_salon` (default): they join the queue for free (`POST /api/queue`) and pay at the counter.
 * - `online`: they pay through the payment provider first (`POST /api/payments`).
 */
export const PAYMENT_MODES = ["in_salon", "online"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const DISABLED_IN_THIS_MODE_MESSAGE = "Denne funksjonen er ikke slått på for salongen";

function isPaymentMode(value: string): value is PaymentMode {
  return (PAYMENT_MODES as readonly string[]).includes(value);
}

/** Reads PAYMENT_MODE. A typo must not silently switch payments on or off, so unknown values throw. */
export function readPaymentMode(config: ConfigService): PaymentMode {
  const value = config.get<string>("PAYMENT_MODE") ?? "in_salon";
  if (!isPaymentMode(value)) {
    throw new Error(`PAYMENT_MODE must be one of ${PAYMENT_MODES.join(", ")}; got "${value}"`);
  }
  return value;
}

/** Guard for routes that only exist in one payment mode; elsewhere they answer 404. */
export function PaymentModeGuard(mode: PaymentMode): Type<CanActivate> {
  @Injectable()
  class RequirePaymentMode implements CanActivate {
    constructor(private readonly config: ConfigService) {}

    canActivate(): boolean {
      if (readPaymentMode(this.config) !== mode) {
        throw new NotFoundException(DISABLED_IN_THIS_MODE_MESSAGE);
      }
      return true;
    }
  }
  return mixin(RequirePaymentMode);
}
