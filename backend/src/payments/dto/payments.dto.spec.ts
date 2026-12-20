import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { Booking, BookingStatus } from "../../bookings/entities/booking.entity";
import { Payment, PaymentStatus, decimalTransformer } from "../entities/payment.entity";
import { PaymentResponseDto } from "./payment-response.dto";
import { StartPaymentDto } from "./start-payment.dto";

describe("StartPaymentDto", () => {
  const valid = {
    serviceId: "3f2c4b8e-1a6d-4e5f-9b7c-2d8e0f1a3b4c",
    firstName: "Kari",
    phoneNumber: "+47 912 34 567",
  };

  it("accepts a valid payload", async () => {
    await expect(validate(plainToInstance(StartPaymentDto, valid))).resolves.toHaveLength(0);
  });

  it("accepts a payload without a phone number", async () => {
    const { phoneNumber: _phoneNumber, ...rest } = valid;
    await expect(validate(plainToInstance(StartPaymentDto, rest))).resolves.toHaveLength(0);
  });

  it.each([
    ["a non-uuid service id", { serviceId: "abc" }, "serviceId"],
    ["an empty first name", { firstName: "" }, "firstName"],
    ["an overlong first name", { firstName: "x".repeat(101) }, "firstName"],
    ["an overlong phone number", { phoneNumber: "1".repeat(31) }, "phoneNumber"],
  ])("rejects %s", async (_label, override, property) => {
    const errors = await validate(
      plainToInstance(StartPaymentDto, { ...valid, ...override }),
    );
    expect(errors.map((error) => error.property)).toEqual([property]);
  });
});

describe("PaymentResponseDto", () => {
  const payment = {
    id: "payment-1",
    status: PaymentStatus.CAPTURED,
    amount: 299,
    currency: "NOK",
    provider: "fake",
    failureReason: null,
    redirectUrl: null,
    booking: {
      id: "booking-1",
      status: BookingStatus.CONFIRMED,
      service: { name: "Standard Klipp" },
      customer: { firstName: "Kari", phoneNumber: "912 34 567", email: "k@x.no" },
    } as unknown as Booking,
  } as Payment;

  it("maps a payment without leaking contact details", () => {
    expect(PaymentResponseDto.fromEntity(payment)).toEqual({
      id: "payment-1",
      status: PaymentStatus.CAPTURED,
      amount: 299,
      currency: "NOK",
      provider: "fake",
      failureReason: null,
      booking: {
        id: "booking-1",
        status: BookingStatus.CONFIRMED,
        serviceName: "Standard Klipp",
        firstName: "Kari",
      },
    });
  });

  it("includes the redirect URL only while the payment is in flight", () => {
    const redirect = { redirectUrl: "https://pay.example" };
    expect(
      PaymentResponseDto.fromEntity({ ...payment, ...redirect, status: PaymentStatus.PENDING })
        .redirectUrl,
    ).toBe("https://pay.example");
    expect(PaymentResponseDto.fromEntity({ ...payment, ...redirect }).redirectUrl).toBeUndefined();
  });
});

describe("decimalTransformer", () => {
  it("reads numeric strings as numbers", () => {
    expect(decimalTransformer.from("299.50")).toBe(299.5);
  });

  it("keeps null", () => {
    expect(decimalTransformer.from(null)).toBeNull();
  });

  it("writes numbers unchanged", () => {
    expect(decimalTransformer.to(299.5)).toBe(299.5);
  });
});
