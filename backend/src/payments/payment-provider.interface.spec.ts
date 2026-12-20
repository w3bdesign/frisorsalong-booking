import { PAYMENT_PROVIDER, toMinorUnits } from "./payment-provider.interface";

describe("payment provider helpers", () => {
  it.each([
    [299, 29900],
    [299.5, 29950],
    [0.1 + 0.2, 30],
  ])("toMinorUnits(%p) is %p", (amount, expected) => {
    expect(toMinorUnits(amount)).toBe(expected);
  });

  it("exposes a unique injection token", () => {
    expect(typeof PAYMENT_PROVIDER).toBe("symbol");
  });
});
