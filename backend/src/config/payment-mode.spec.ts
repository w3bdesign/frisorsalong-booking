import { ExecutionContext, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DISABLED_IN_THIS_MODE_MESSAGE, PaymentModeGuard, readPaymentMode } from "./payment-mode";

const configWith = (value: string | undefined): ConfigService =>
  ({ get: jest.fn().mockReturnValue(value) }) as unknown as ConfigService;

describe("readPaymentMode", () => {
  it("defaults to paying in the salon", () => {
    expect(readPaymentMode(configWith(undefined))).toBe("in_salon");
  });

  it("accepts both modes", () => {
    expect(readPaymentMode(configWith("in_salon"))).toBe("in_salon");
    expect(readPaymentMode(configWith("online"))).toBe("online");
  });

  it("refuses unknown values instead of guessing", () => {
    expect(() => readPaymentMode(configWith("onlnie"))).toThrow('PAYMENT_MODE must be one of in_salon, online; got "onlnie"');
  });
});

describe("PaymentModeGuard", () => {
  const context = {} as ExecutionContext;

  it("lets requests through in the matching mode", () => {
    const Guard = PaymentModeGuard("online");
    expect(new Guard(configWith("online")).canActivate(context)).toBe(true);
  });

  it("answers 404 in the other mode", () => {
    const Guard = PaymentModeGuard("online");
    expect(() => new Guard(configWith("in_salon")).canActivate(context)).toThrow(
      new NotFoundException(DISABLED_IN_THIS_MODE_MESSAGE),
    );
  });
});
