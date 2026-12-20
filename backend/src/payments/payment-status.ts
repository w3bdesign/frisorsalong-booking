import { BookingStatus } from "../bookings/entities/booking.entity";
import { PaymentStatus } from "./entities/payment.entity";

/**
 * Allowed payment status changes. Anything else (including a repeated or
 * out-of-order webhook) is ignored, which makes status updates idempotent.
 */
const TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  [PaymentStatus.PENDING]: [
    PaymentStatus.AUTHORIZED,
    PaymentStatus.CAPTURED,
    PaymentStatus.FAILED,
    PaymentStatus.CANCELLED,
  ],
  [PaymentStatus.AUTHORIZED]: [
    PaymentStatus.CAPTURED,
    PaymentStatus.FAILED,
    PaymentStatus.CANCELLED,
  ],
  [PaymentStatus.CAPTURED]: [PaymentStatus.REFUNDED],
  [PaymentStatus.FAILED]: [],
  [PaymentStatus.CANCELLED]: [],
  [PaymentStatus.REFUNDED]: [],
};

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isFinalPaymentStatus(status: PaymentStatus): boolean {
  return TRANSITIONS[status].length === 0 || status === PaymentStatus.CAPTURED;
}

export interface BookingTransition {
  /** Booking statuses the change may be applied from; anything else is left alone. */
  from: readonly BookingStatus[];
  to: BookingStatus;
}

/**
 * The booking change that follows a payment status, or null to leave the
 * booking alone. Capture and failure only move a booking that is still waiting
 * for payment; a refund also takes a confirmed booking out of the queue.
 */
export function bookingTransitionFor(status: PaymentStatus): BookingTransition | null {
  switch (status) {
    case PaymentStatus.CAPTURED:
      return { from: [BookingStatus.AWAITING_PAYMENT], to: BookingStatus.CONFIRMED };
    case PaymentStatus.FAILED:
    case PaymentStatus.CANCELLED:
      return { from: [BookingStatus.AWAITING_PAYMENT], to: BookingStatus.CANCELLED };
    case PaymentStatus.REFUNDED:
      return {
        from: [BookingStatus.AWAITING_PAYMENT, BookingStatus.PENDING, BookingStatus.CONFIRMED],
        to: BookingStatus.CANCELLED,
      };
    default:
      return null;
  }
}
