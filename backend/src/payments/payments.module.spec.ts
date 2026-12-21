import { DynamicModule, FactoryProvider, Provider } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PaymentsModule } from "./payments.module";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { PAYMENT_PROVIDER } from "./payment-provider.interface";
import { createPaymentProvider } from "./payment-provider.factory";
import { FakePaymentProvider } from "./providers/fake-payment.provider";
import { BookingsModule } from "../bookings/bookings.module";
import { ShopsModule } from "../shops/shops.module";
import { AuthModule } from "../auth/auth.module";

describe("PaymentsModule", () => {
  const imports = Reflect.getMetadata("imports", PaymentsModule) as (
    | DynamicModule
    | (new () => unknown)
  )[];
  const providers = Reflect.getMetadata("providers", PaymentsModule) as Provider[];

  const paymentProvider = providers.find(
    (p): p is FactoryProvider =>
      typeof p === "object" && "provide" in p && p.provide === PAYMENT_PROVIDER,
  );

  it("imports the modules payments depend on", () => {
    expect(imports).toEqual(
      expect.arrayContaining([BookingsModule, ShopsModule, AuthModule]),
    );
    expect(
      imports.some(
        (imp) => typeof imp === "object" && imp.module === TypeOrmModule,
      ),
    ).toBe(true);
  });

  it("registers the controller and exports the service", () => {
    expect(Reflect.getMetadata("controllers", PaymentsModule)).toEqual([
      PaymentsController,
    ]);
    expect(providers).toContain(PaymentsService);
    expect(Reflect.getMetadata("exports", PaymentsModule)).toEqual([
      PaymentsService,
    ]);
  });

  it("builds the payment provider from config with the factory", () => {
    expect(paymentProvider?.inject).toEqual([ConfigService]);
    expect(paymentProvider?.useFactory).toBe(createPaymentProvider);

    const config = { get: () => undefined } as unknown as ConfigService;
    const provider: unknown = paymentProvider?.useFactory(config);

    expect(provider).toBeInstanceOf(FakePaymentProvider);
  });
});
