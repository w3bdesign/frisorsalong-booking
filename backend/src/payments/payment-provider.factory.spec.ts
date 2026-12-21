import { ConfigService } from "@nestjs/config";
import { createPaymentProvider } from "./payment-provider.factory";
import { FakePaymentProvider } from "./providers/fake-payment.provider";

const configWith = (values: Record<string, string>): ConfigService =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe("createPaymentProvider", () => {
  it("defaults to the fake provider", () => {
    expect(createPaymentProvider(configWith({}))).toBeInstanceOf(
      FakePaymentProvider,
    );
  });

  it("uses the configured webhook secret", () => {
    const provider = createPaymentProvider(
      configWith({ PAYMENT_PROVIDER: "fake", FAKE_PAYMENT_WEBHOOK_SECRET: "s3cret" }),
    ) as FakePaymentProvider;

    expect(provider.sign("body")).toBe(new FakePaymentProvider("s3cret").sign("body"));
  });

  it("refuses the fake provider in production", () => {
    expect(() =>
      createPaymentProvider(configWith({ NODE_ENV: "production" })),
    ).toThrow(/PAYMENT_ALLOW_FAKE/);
  });

  it("allows the fake provider in production when explicitly enabled with a secret", () => {
    expect(
      createPaymentProvider(
        configWith({
          NODE_ENV: "production",
          PAYMENT_ALLOW_FAKE: "true",
          FAKE_PAYMENT_WEBHOOK_SECRET: "prod-secret",
        }),
      ),
    ).toBeInstanceOf(FakePaymentProvider);
  });

  it("requires a webhook secret in production instead of the public default", () => {
    expect(() =>
      createPaymentProvider(configWith({ NODE_ENV: "production", PAYMENT_ALLOW_FAKE: "true" })),
    ).toThrow("FAKE_PAYMENT_WEBHOOK_SECRET must be set");
  });

  it("rejects an empty webhook secret", () => {
    expect(() =>
      createPaymentProvider(configWith({ FAKE_PAYMENT_WEBHOOK_SECRET: "" })),
    ).toThrow("must not be empty");
  });

  it("fails fast on an unknown provider", () => {
    expect(() =>
      createPaymentProvider(configWith({ PAYMENT_PROVIDER: "stripe" })),
    ).toThrow('Unknown PAYMENT_PROVIDER "stripe". Supported: fake.');
  });
});
