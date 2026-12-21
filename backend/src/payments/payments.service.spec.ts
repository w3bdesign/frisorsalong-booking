import {
  BadGatewayException,
  BadRequestException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { In, QueryFailedError } from "typeorm";
import { BookingsService } from "../bookings/bookings.service";
import { ShopsService } from "../shops/shops.service";
import { Booking, BookingStatus } from "../bookings/entities/booking.entity";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { Payment, PaymentStatus } from "./entities/payment.entity";
import { PAYMENT_PROVIDER, PaymentProvider } from "./payment-provider.interface";
import { PaymentsService, PROVIDER_UNAVAILABLE_REASON } from "./payments.service";

const shop = { shopName: "Test Shop" } as ShopCode;
const dto = { serviceId: "service-1", firstName: "Kari", phoneNumber: "912 34 567" };

function makeBooking(): Booking {
  return {
    id: "booking-1",
    status: BookingStatus.AWAITING_PAYMENT,
    totalPrice: "299.00" as unknown as number,
    service: { id: "service-1", name: "Standard Klipp" },
    customer: { firstName: "Kari", phoneNumber: "912 34 567" },
  } as unknown as Booking;
}

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "payment-1",
    booking: makeBooking(),
    provider: "fake",
    providerReference: "fake_ref",
    amount: 299,
    currency: "NOK",
    status: PaymentStatus.PENDING,
    failureReason: null,
    redirectUrl: null,
    idempotencyKey: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}


// Opening hours are tested in ShopsService; here the salon is always open unless a test says otherwise.
const shopsService = { assertAcceptsWalkIns: jest.fn() };

describe("PaymentsService", () => {
  let service: PaymentsService;
  let config: Record<string, string>;

  const bookingRepository = { update: jest.fn() };
  const paymentRepository: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    manager: { transaction: jest.Mock };
  } = {
    create: jest.fn((value: Partial<Payment>) => value),
    save: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    // Status changes run in a transaction; the entity manager hands out these same mocks.
    manager: {
      transaction: jest.fn(
        (work: (manager: { getRepository: (entity: unknown) => unknown }) => Promise<unknown>) =>
          work({
            getRepository: (entity: unknown) =>
              entity === Payment ? paymentRepository : bookingRepository,
          }),
      ),
    },
  };
  const bookingsService = { createWalkIn: jest.fn() };
  const provider: jest.Mocked<PaymentProvider> = {
    name: "fake",
    createPayment: jest.fn(),
    getPayment: jest.fn(),
    refund: jest.fn(),
    parseWebhook: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    config = {};
    paymentRepository.save.mockImplementation((value: Partial<Payment>) =>
      Promise.resolve({ ...value, id: "payment-1" }),
    );
    paymentRepository.update.mockResolvedValue({ affected: 1 });
    bookingRepository.update.mockResolvedValue({ affected: 1 });
    bookingsService.createWalkIn.mockResolvedValue(makeBooking());

    const moduleRef = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getRepositoryToken(Payment), useValue: paymentRepository },
        { provide: getRepositoryToken(Booking), useValue: bookingRepository },
        { provide: BookingsService, useValue: bookingsService },
        { provide: ShopsService, useValue: shopsService },
        { provide: PAYMENT_PROVIDER, useValue: provider },
        { provide: ConfigService, useValue: { get: (key: string) => config[key] } },
      ],
    }).compile();

    service = moduleRef.get(PaymentsService);
  });

  describe("startWalkInPayment", () => {
    it("creates an awaiting-payment booking and a payment for the service price", async () => {
      provider.createPayment.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.CAPTURED,
      });

      const result = await service.startWalkInPayment(dto, shop);

      expect(bookingsService.createWalkIn).toHaveBeenCalledWith(
        dto,
        shop,
        BookingStatus.AWAITING_PAYMENT,
        expect.anything(), // the transaction's entity manager
      );
      expect(paymentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 299, currency: "NOK", provider: "fake" }),
      );
      expect(provider.createPayment).toHaveBeenCalledWith({
        paymentId: "payment-1",
        amount: 299,
        currency: "NOK",
        description: "Standard Klipp – Test Shop",
        returnUrl: "http://localhost:5173/payment/return?paymentId=payment-1",
        customer: { firstName: "Kari", phoneNumber: "912 34 567" },
      });
      expect(result.status).toBe(PaymentStatus.CAPTURED);
      expect(result.booking.status).toBe(BookingStatus.CONFIRMED);
      expect(result.redirectUrl).toBeUndefined();
      expect(bookingRepository.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "booking-1" }),
        { status: BookingStatus.CONFIRMED },
      );
    });

    it("builds the return URL from PUBLIC_APP_URL and passes a redirect through", async () => {
      config.PUBLIC_APP_URL = "https://salon.example/";
      provider.createPayment.mockResolvedValue({
        providerReference: "ref",
        status: PaymentStatus.PENDING,
        redirectUrl: "https://provider.example/checkout",
      });

      const result = await service.startWalkInPayment(dto, shop);

      expect(provider.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          returnUrl: "https://salon.example/payment/return?paymentId=payment-1",
        }),
      );
      expect(result.redirectUrl).toBe("https://provider.example/checkout");
      expect(result.status).toBe(PaymentStatus.PENDING);
      expect(bookingRepository.update).not.toHaveBeenCalled();
    });

    it("cancels the booking when the payment is declined", async () => {
      provider.createPayment.mockResolvedValue({
        providerReference: "ref",
        status: PaymentStatus.FAILED,
        failureReason: "Declined",
      });

      const result = await service.startWalkInPayment(dto, shop);

      expect(result.status).toBe(PaymentStatus.FAILED);
      expect(result.failureReason).toBe("Declined");
      expect(bookingRepository.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "booking-1" }),
        expect.objectContaining({
          status: BookingStatus.CANCELLED,
          cancellationReason: "Declined",
          cancelledAt: expect.any(Date) as Date,
        }),
      );
    });

    it("marks the payment failed and answers 502 when the provider errors", async () => {
      provider.createPayment.mockRejectedValue(new Error("timeout"));

      await expect(service.startWalkInPayment(dto, shop)).rejects.toThrow(
        BadGatewayException,
      );
      expect(paymentRepository.update).toHaveBeenCalledWith(
        { id: "payment-1", status: PaymentStatus.PENDING },
        expect.objectContaining({
          status: PaymentStatus.FAILED,
          failureReason: PROVIDER_UNAVAILABLE_REASON,
        }),
      );
    });

    it("does not mark the payment failed when the database fails after the provider answered", async () => {
      provider.createPayment.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.CAPTURED,
      });
      // The first transaction creates the booking and payment; the status update fails.
      const transaction = paymentRepository.manager.transaction;
      const createInTransaction = transaction.getMockImplementation() as (...args: unknown[]) => unknown;
      transaction
        .mockImplementationOnce(createInTransaction)
        .mockRejectedValueOnce(new Error("db down"));

      await expect(service.startWalkInPayment(dto, shop)).rejects.toThrow("db down");
      expect(transaction).toHaveBeenCalledTimes(2);
      expect(paymentRepository.update).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ status: PaymentStatus.FAILED }),
      );
    });

    it("propagates other database errors from creating the booking", async () => {
      paymentRepository.manager.transaction.mockRejectedValueOnce(new Error("db down"));

      await expect(service.startWalkInPayment(dto, shop, "key-1")).rejects.toThrow("db down");
      expect(provider.createPayment).not.toHaveBeenCalled();
    });

    it("stores the idempotency key with the new payment", async () => {
      paymentRepository.findOne.mockResolvedValue(null);
      provider.createPayment.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.CAPTURED,
      });

      await service.startWalkInPayment(dto, shop, "key-1");

      expect(paymentRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { idempotencyKey: "key-1" } }),
      );
      expect(paymentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ idempotencyKey: "key-1" }),
      );
    });

    it("returns the stored payment for a repeated idempotency key", async () => {
      paymentRepository.findOne.mockResolvedValue(
        makePayment({ status: PaymentStatus.CAPTURED, idempotencyKey: "key-1" }),
      );

      const result = await service.startWalkInPayment(dto, shop, "key-1");

      expect(result.id).toBe("payment-1");
      expect(result.status).toBe(PaymentStatus.CAPTURED);
      expect(bookingsService.createWalkIn).not.toHaveBeenCalled();
      expect(provider.createPayment).not.toHaveBeenCalled();
    });

    it("treats a missing phone number on both sides as the same request", async () => {
      const payment = makePayment({ status: PaymentStatus.CAPTURED });
      payment.booking.customer.phoneNumber = null;
      paymentRepository.findOne.mockResolvedValue(payment);
      const { phoneNumber: _phoneNumber, ...withoutPhone } = dto;

      await expect(
        service.startWalkInPayment(withoutPhone, shop, "key-1"),
      ).resolves.toMatchObject({ id: "payment-1" });
    });

    it.each([
      ["service", { serviceId: "service-2" }],
      ["name", { firstName: "Ola" }],
      ["phone number", { phoneNumber: "999 99 999" }],
    ])("rejects a reused idempotency key with a different %s", async (_label, change) => {
      paymentRepository.findOne.mockResolvedValue(makePayment());

      await expect(
        service.startWalkInPayment({ ...dto, ...change }, shop, "key-1"),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it("answers with the winner's payment when a concurrent request used the same key", async () => {
      const duplicate = new QueryFailedError("INSERT", [], {
        code: "23505",
        constraint: "UQ_payments_idempotency_key",
      } as unknown as Error);
      paymentRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePayment({ status: PaymentStatus.CAPTURED }));
      paymentRepository.manager.transaction.mockRejectedValueOnce(duplicate);

      const result = await service.startWalkInPayment(dto, shop, "key-1");

      expect(result.status).toBe(PaymentStatus.CAPTURED);
      expect(provider.createPayment).not.toHaveBeenCalled();
    });

    it.each([
      ["another unique index", { code: "23505", constraint: "other" }, "key-1"],
      ["a request without a key", { code: "23505", constraint: "UQ_payments_idempotency_key" }, undefined],
    ])("rethrows a unique violation on %s", async (_label, driverError, key) => {
      const error = new QueryFailedError("INSERT", [], driverError as unknown as Error);
      paymentRepository.findOne.mockResolvedValue(null);
      paymentRepository.manager.transaction.mockRejectedValueOnce(error);

      await expect(service.startWalkInPayment(dto, shop, key)).rejects.toBe(error);
    });

    it("rethrows the unique violation if the winning payment cannot be read", async () => {
      const error = new QueryFailedError("INSERT", [], {
        code: "23505",
        constraint: "UQ_payments_idempotency_key",
      } as unknown as Error);
      paymentRepository.findOne.mockResolvedValue(null);
      paymentRepository.manager.transaction.mockRejectedValueOnce(error);

      await expect(service.startWalkInPayment(dto, shop, "key-1")).rejects.toBe(error);
    });

    it("rethrows HTTP errors from the provider unchanged", async () => {
      provider.createPayment.mockRejectedValue(new BadRequestException("bad"));

      await expect(service.startWalkInPayment(dto, shop)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe("getStatus", () => {
    it("returns a settled payment without asking the provider", async () => {
      paymentRepository.findOne.mockResolvedValue(
        makePayment({ status: PaymentStatus.CAPTURED }),
      );

      const result = await service.getStatus("payment-1");

      expect(result.status).toBe(PaymentStatus.CAPTURED);
      expect(provider.getPayment).not.toHaveBeenCalled();
    });

    it("refreshes an in-flight payment from the provider", async () => {
      paymentRepository.findOne.mockResolvedValue(makePayment());
      provider.getPayment.mockResolvedValue({ status: PaymentStatus.CAPTURED });

      const result = await service.getStatus("payment-1");

      expect(provider.getPayment).toHaveBeenCalledWith("fake_ref");
      expect(result.status).toBe(PaymentStatus.CAPTURED);
    });

    it("does not ask the provider when there is no reference yet", async () => {
      paymentRepository.findOne.mockResolvedValue(
        makePayment({ providerReference: null }),
      );

      const result = await service.getStatus("payment-1");

      expect(provider.getPayment).not.toHaveBeenCalled();
      expect(result.status).toBe(PaymentStatus.PENDING);
    });

    it("throws when the payment does not exist", async () => {
      paymentRepository.findOne.mockResolvedValue(null);
      await expect(service.getStatus("missing")).rejects.toThrow(NotFoundException);
    });
  });

  describe("status transitions", () => {
    it("is a no-op for a repeated status", async () => {
      paymentRepository.findOne.mockResolvedValue(makePayment());
      provider.getPayment.mockResolvedValue({ status: PaymentStatus.PENDING });

      await service.getStatus("payment-1");

      expect(paymentRepository.update).toHaveBeenCalledWith(
        { id: "payment-1" },
        { providerReference: "fake_ref", redirectUrl: null },
      );
      expect(bookingRepository.update).not.toHaveBeenCalled();
    });

    it("ignores a disallowed transition", async () => {
      paymentRepository.findOne.mockResolvedValue(
        makePayment({ status: PaymentStatus.CAPTURED }),
      );
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.FAILED,
      });

      await service.handleWebhook("fake", {}, Buffer.from("{}"));

      expect(Logger.prototype.warn).toHaveBeenCalled();
      expect(bookingRepository.update).not.toHaveBeenCalled();
    });

    it("reports the stored state when a concurrent request won the update", async () => {
      paymentRepository.findOne
        .mockResolvedValueOnce(makePayment())
        .mockResolvedValueOnce(makePayment({ status: PaymentStatus.CAPTURED }));
      paymentRepository.update.mockResolvedValue({ affected: 0 });
      provider.getPayment.mockResolvedValue({ status: PaymentStatus.CAPTURED });

      const result = await service.getStatus("payment-1");

      expect(result.status).toBe(PaymentStatus.CAPTURED);
      expect(bookingRepository.update).not.toHaveBeenCalled();
    });

    it("uses a default reason when a cancellation has none", async () => {
      paymentRepository.findOne.mockResolvedValue(makePayment());
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.CANCELLED,
      });

      await service.handleWebhook("fake", {}, Buffer.from("{}"));

      expect(bookingRepository.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "booking-1" }),
        expect.objectContaining({
          status: BookingStatus.CANCELLED,
          cancellationReason: "Betalingen ble ikke fullført",
        }),
      );
    });

    it("cancels the booking on a refund", async () => {
      paymentRepository.findOne.mockResolvedValue(
        makePayment({ status: PaymentStatus.CAPTURED }),
      );
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.REFUNDED,
      });

      await service.handleWebhook("fake", {}, Buffer.from("{}"));

      expect(paymentRepository.update).toHaveBeenCalledWith(
        { id: "payment-1", status: PaymentStatus.CAPTURED },
        expect.objectContaining({ status: PaymentStatus.REFUNDED }),
      );
      expect(bookingRepository.update).toHaveBeenCalledWith(
        {
          id: "booking-1",
          status: In([BookingStatus.AWAITING_PAYMENT, BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        },
        expect.objectContaining({
          status: BookingStatus.CANCELLED,
          cancellationReason: "Betalingen ble refundert",
        }),
      );
    });

    it("only confirms a booking that is still awaiting payment, and warns otherwise", async () => {
      const payment = makePayment();
      payment.booking.status = BookingStatus.CANCELLED; // staff cancelled it meanwhile
      paymentRepository.findOne.mockResolvedValue(payment);
      bookingRepository.update.mockResolvedValue({ affected: 0 });
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.CAPTURED,
      });

      await service.handleWebhook("fake", {}, Buffer.from("{}"));

      expect(bookingRepository.update).toHaveBeenCalledWith(
        { id: "booking-1", status: In([BookingStatus.AWAITING_PAYMENT]) },
        { status: BookingStatus.CONFIRMED },
      );
      expect(payment.booking.status).toBe(BookingStatus.CANCELLED);
      expect(Logger.prototype.warn).toHaveBeenCalledWith(
        expect.stringContaining("review manually"),
      );
    });
  });

  it("moves a payment that needs no booking change (authorized) without touching the booking", async () => {
    paymentRepository.findOne.mockResolvedValue(makePayment());
    provider.getPayment.mockResolvedValue({ status: PaymentStatus.AUTHORIZED });

    const result = await service.getStatus("payment-1");

    expect(result.status).toBe(PaymentStatus.AUTHORIZED);
    expect(bookingRepository.update).not.toHaveBeenCalled();
  });

  describe("handleWebhook", () => {
    it("rejects webhooks for another provider", async () => {
      await expect(
        service.handleWebhook("stripe", {}, Buffer.from("{}")),
      ).rejects.toThrow(NotFoundException);
      expect(provider.parseWebhook).not.toHaveBeenCalled();
    });

    it("rejects events for unknown payments", async () => {
      provider.parseWebhook.mockResolvedValue({
        providerReference: "unknown",
        status: PaymentStatus.CAPTURED,
      });
      paymentRepository.findOne.mockResolvedValue(null);

      await expect(
        service.handleWebhook("fake", {}, Buffer.from("{}")),
      ).rejects.toThrow("Ukjent betaling");
    });

    it("looks the payment up by provider and reference", async () => {
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_ref",
        status: PaymentStatus.CAPTURED,
      });
      paymentRepository.findOne.mockResolvedValue(makePayment());

      await service.handleWebhook("fake", { "x-sig": "1" }, Buffer.from("{}"));

      expect(provider.parseWebhook).toHaveBeenCalledWith({ "x-sig": "1" }, Buffer.from("{}"));
      expect(paymentRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { providerReference: "fake_ref", provider: "fake" },
        }),
      );
    });
  });

  describe("webhook lookup by our payment id", () => {
    const paymentId = "3f2c4b8e-1a6d-4e5f-9b7c-2d8e0f1a3b4c";

    it("finds a payment whose provider reference is not stored yet", async () => {
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_new",
        paymentId,
        status: PaymentStatus.CAPTURED,
      });
      paymentRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePayment({ providerReference: null }));

      await service.handleWebhook("fake", {}, Buffer.from("{}"));

      expect(paymentRepository.findOne).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { id: paymentId, provider: "fake" } }),
      );
      expect(paymentRepository.update).toHaveBeenCalledWith(
        { id: "payment-1", status: PaymentStatus.PENDING },
        expect.objectContaining({ status: PaymentStatus.CAPTURED, providerReference: "fake_new" }),
      );
    });

    it("rejects a payment id that belongs to another provider reference", async () => {
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_other",
        paymentId,
        status: PaymentStatus.CAPTURED,
      });
      paymentRepository.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(makePayment());

      await expect(service.handleWebhook("fake", {}, Buffer.from("{}"))).rejects.toThrow(
        "Ukjent betaling",
      );
    });

    it("does not query by an id that is not a UUID", async () => {
      provider.parseWebhook.mockResolvedValue({
        providerReference: "fake_other",
        paymentId: "not-a-uuid",
        status: PaymentStatus.CAPTURED,
      });
      paymentRepository.findOne.mockResolvedValue(null);

      await expect(service.handleWebhook("fake", {}, Buffer.from("{}"))).rejects.toThrow(
        "Ukjent betaling",
      );
      expect(paymentRepository.findOne).toHaveBeenCalledTimes(1);
    });
  });

  describe("findLatestForBooking", () => {
    it("returns the latest payment", async () => {
      paymentRepository.findOne.mockResolvedValue(makePayment());

      const result = await service.findLatestForBooking("booking-1");

      expect(result?.id).toBe("payment-1");
      expect(paymentRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { booking: { id: "booking-1" } },
          order: { createdAt: "DESC" },
        }),
      );
    });

    it("returns null for a booking without online payment", async () => {
      paymentRepository.findOne.mockResolvedValue(null);
      await expect(service.findLatestForBooking("booking-1")).resolves.toBeNull();
    });
  });
});
