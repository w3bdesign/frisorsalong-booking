import { BadRequestException, RawBodyRequest } from "@nestjs/common";
import { Request } from "express";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { PaymentResponseDto } from "./dto/payment-response.dto";

describe("PaymentsController", () => {
  const response = { id: "payment-1" } as PaymentResponseDto;
  const paymentsService = {
    startWalkInPayment: jest.fn().mockResolvedValue(response),
    findLatestForBooking: jest.fn().mockResolvedValue(response),
    getStatus: jest.fn().mockResolvedValue(response),
    handleWebhook: jest.fn().mockResolvedValue(undefined),
  };
  const controller = new PaymentsController(
    paymentsService as unknown as PaymentsService,
  );
  const dto = { serviceId: "service-1", firstName: "Kari" };

  beforeEach(() => jest.clearAllMocks());

  it("starts a payment for the request's shop", async () => {
    const shop = { code: "SHOP123" } as ShopCode;

    await expect(
      controller.start(dto, { shop } as unknown as Request & { shop: ShopCode }),
    ).resolves.toBe(response);
    expect(paymentsService.startWalkInPayment).toHaveBeenCalledWith(dto, shop, undefined);
  });

  it("passes a valid idempotency key through", async () => {
    const shop = { code: "SHOP123" } as ShopCode;
    const key = "3f2c4b8e-1a6d-4e5f-9b7c-2d8e0f1a3b4c";

    await controller.start(dto, { shop } as unknown as Request & { shop: ShopCode }, key);

    expect(paymentsService.startWalkInPayment).toHaveBeenCalledWith(dto, shop, key);
  });

  it.each([["an empty key", ""], ["a key with spaces", "a b"], ["an overlong key", "k".repeat(256)]])(
    "rejects %s",
    async (_label, key) => {
      const shop = { code: "SHOP123" } as ShopCode;
      await expect(
        controller.start(dto, { shop } as unknown as Request & { shop: ShopCode }, key),
      ).rejects.toThrow(BadRequestException);
      expect(paymentsService.startWalkInPayment).not.toHaveBeenCalled();
    },
  );

  it("requires shop information", async () => {
    await expect(controller.start(dto, {} as Request)).rejects.toThrow(
      BadRequestException,
    );
  });

  it("returns the latest payment for a booking", async () => {
    await expect(controller.findForBooking("booking-1")).resolves.toBe(response);
    expect(paymentsService.findLatestForBooking).toHaveBeenCalledWith("booking-1");
  });

  it("returns a payment status", async () => {
    await expect(controller.getStatus("payment-1")).resolves.toBe(response);
    expect(paymentsService.getStatus).toHaveBeenCalledWith("payment-1");
  });

  it("hands the raw webhook body to the service", async () => {
    const rawBody = Buffer.from("{}");
    const headers = { "x-fake-signature": "abc" };

    await expect(
      controller.webhook("fake", headers, { rawBody } as RawBodyRequest<Request>),
    ).resolves.toEqual({ received: true });
    expect(paymentsService.handleWebhook).toHaveBeenCalledWith("fake", headers, rawBody);
  });

  it("rejects a webhook without a body", async () => {
    await expect(
      controller.webhook("fake", {}, {} as RawBodyRequest<Request>),
    ).rejects.toThrow("Forespørselen mangler innhold");
  });
});
