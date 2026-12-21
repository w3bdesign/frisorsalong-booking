import { BookingStatus } from "../bookings/entities/booking.entity";
import { PaymentStatus } from "./entities/payment.entity";
import {
  bookingTransitionFor,
  canTransition,
  isFinalPaymentStatus,
} from "./payment-status";

describe("payment status rules", () => {
  it.each([
    [PaymentStatus.PENDING, PaymentStatus.CAPTURED, true],
    [PaymentStatus.PENDING, PaymentStatus.AUTHORIZED, true],
    [PaymentStatus.AUTHORIZED, PaymentStatus.CAPTURED, true],
    [PaymentStatus.CAPTURED, PaymentStatus.REFUNDED, true],
    [PaymentStatus.CAPTURED, PaymentStatus.FAILED, false],
    [PaymentStatus.FAILED, PaymentStatus.CAPTURED, false],
    [PaymentStatus.REFUNDED, PaymentStatus.CAPTURED, false],
    [PaymentStatus.CANCELLED, PaymentStatus.PENDING, false],
  ])("canTransition(%s → %s) is %s", (from, to, expected) => {
    expect(canTransition(from, to)).toBe(expected);
  });

  it.each([
    [PaymentStatus.PENDING, false],
    [PaymentStatus.AUTHORIZED, false],
    [PaymentStatus.CAPTURED, true],
    [PaymentStatus.FAILED, true],
    [PaymentStatus.CANCELLED, true],
    [PaymentStatus.REFUNDED, true],
  ])("isFinalPaymentStatus(%s) is %s", (status, expected) => {
    expect(isFinalPaymentStatus(status)).toBe(expected);
  });

  const AWAITING = [BookingStatus.AWAITING_PAYMENT];

  it.each([
    [PaymentStatus.CAPTURED, { from: AWAITING, to: BookingStatus.CONFIRMED }],
    [PaymentStatus.FAILED, { from: AWAITING, to: BookingStatus.CANCELLED }],
    [PaymentStatus.CANCELLED, { from: AWAITING, to: BookingStatus.CANCELLED }],
    [
      PaymentStatus.REFUNDED,
      {
        from: [BookingStatus.AWAITING_PAYMENT, BookingStatus.PENDING, BookingStatus.CONFIRMED],
        to: BookingStatus.CANCELLED,
      },
    ],
    [PaymentStatus.PENDING, null],
    [PaymentStatus.AUTHORIZED, null],
  ])("bookingTransitionFor(%s) is %o", (status, expected) => {
    expect(bookingTransitionFor(status)).toEqual(expected);
  });
});
