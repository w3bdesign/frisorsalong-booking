import { ConfigService } from "@nestjs/config";
import { PaymentProvider } from "./payment-provider.interface";
import { FakePaymentProvider } from "./providers/fake-payment.provider";

export const SUPPORTED_PAYMENT_PROVIDERS = ["fake"] as const;

/**
 * Builds the provider named by PAYMENT_PROVIDER (default "fake"). Fails at
 * startup on an unknown name, and refuses the fake provider in production
 * unless PAYMENT_ALLOW_FAKE=true, so a demo deployment is an explicit choice.
 *
 * To add Stripe or Vipps: implement PaymentProvider and add a case here.
 */
export function createPaymentProvider(config: ConfigService): PaymentProvider {
  const name = config.get<string>("PAYMENT_PROVIDER") ?? "fake";

  switch (name) {
    case "fake": {
      const isProduction = config.get<string>("NODE_ENV") === "production";
      if (isProduction && config.get<string>("PAYMENT_ALLOW_FAKE") !== "true") {
        throw new Error(
          'PAYMENT_PROVIDER is "fake" in production. Configure a real provider, or set PAYMENT_ALLOW_FAKE=true for a demo deployment.',
        );
      }
      const secret = config.get<string>("FAKE_PAYMENT_WEBHOOK_SECRET");
      if (isProduction && !secret) {
        throw new Error(
          "FAKE_PAYMENT_WEBHOOK_SECRET must be set when the fake provider runs in production.",
        );
      }
      if (secret === "") {
        throw new Error("FAKE_PAYMENT_WEBHOOK_SECRET must not be empty.");
      }
      return new FakePaymentProvider(secret ?? "fake-webhook-secret");
    }
    default:
      throw new Error(
        `Unknown PAYMENT_PROVIDER "${name}". Supported: ${SUPPORTED_PAYMENT_PROVIDERS.join(", ")}.`,
      );
  }
}
