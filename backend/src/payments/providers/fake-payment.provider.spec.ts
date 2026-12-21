import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { PaymentStatus } from "../entities/payment.entity";
import { CreatePaymentRequest } from "../payment-provider.interface";
import {
  FAKE_DECLINE_REASON,
  FAKE_SIGNATURE_HEADER,
  FakePaymentProvider,
} from "./fake-payment.provider";

const request = (phoneNumber?: string): CreatePaymentRequest => ({
  paymentId: "payment-1",
  amount: 299,
  currency: "NOK",
  description: "Standard Klipp",
  returnUrl: "http://localhost:5173/payment/return?paymentId=payment-1",
  customer: { firstName: "Kari", phoneNumber },
});

describe("FakePaymentProvider", () => {
  let provider: FakePaymentProvider;

  beforeEach(() => {
    provider = new FakePaymentProvider("test-secret");
  });

  it("is named fake", () => {
    expect(provider.name).toBe("fake");
  });

  describe("createPayment", () => {
    it("captures immediately with no redirect", async () => {
      const result = await provider.createPayment(request("+47 912 34 567"));

      expect(result.status).toBe(PaymentStatus.CAPTURED);
      expect(result.providerReference).toMatch(/^fake_/);
      expect(result.redirectUrl).toBeUndefined();
      expect(result.failureReason).toBeUndefined();
    });

    it("captures when no phone number is given", async () => {
      const result = await provider.createPayment(request());
      expect(result.status).toBe(PaymentStatus.CAPTURED);
    });

    it("declines phone numbers ending in the decline suffix", async () => {
      const result = await provider.createPayment(request("+47 000 00 000"));

      expect(result.status).toBe(PaymentStatus.FAILED);
      expect(result.failureReason).toBe(FAKE_DECLINE_REASON);
    });
  });

  describe("getPayment", () => {
    it("returns the stored status", async () => {
      const { providerReference } = await provider.createPayment(request());
      await expect(provider.getPayment(providerReference)).resolves.toEqual({
        status: PaymentStatus.CAPTURED,
      });
    });

    it("throws for an unknown reference", async () => {
      await expect(provider.getPayment("fake_missing")).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe("refund", () => {
    it("refunds a captured payment in full", async () => {
      const { providerReference } = await provider.createPayment(request());
      await expect(provider.refund(providerReference)).resolves.toEqual({
        status: PaymentStatus.REFUNDED,
      });
    });

    it("refunds part of a captured payment", async () => {
      const { providerReference } = await provider.createPayment(request());
      await expect(provider.refund(providerReference, 100)).resolves.toEqual({
        status: PaymentStatus.REFUNDED,
      });
    });

    it.each([0, -1, 300])("rejects a refund amount of %p", async (amount) => {
      const { providerReference } = await provider.createPayment(request());
      await expect(provider.refund(providerReference, amount)).rejects.toThrow(
        BadRequestException,
      );
    });

    it("rejects refunding a payment that was not captured", async () => {
      const { providerReference } = await provider.createPayment(
        request("00000000"),
      );
      await expect(provider.refund(providerReference)).rejects.toThrow(
        "Bare gjennomførte betalinger kan refunderes",
      );
    });
  });

  describe("parseWebhook", () => {
    const signed = (body: string): Record<string, string> => ({
      [FAKE_SIGNATURE_HEADER]: provider.sign(body),
    });

    it("accepts a correctly signed event and updates its own record", async () => {
      const { providerReference } = await provider.createPayment(request());
      const body = JSON.stringify({
        providerReference,
        status: PaymentStatus.REFUNDED,
      });

      const event = await provider.parseWebhook(signed(body), Buffer.from(body));

      expect(event).toEqual({ providerReference, status: PaymentStatus.REFUNDED });
      await expect(provider.getPayment(providerReference)).resolves.toEqual({
        status: PaymentStatus.REFUNDED,
      });
    });

    it("passes our payment id through when the event carries it", async () => {
      const body = JSON.stringify({
        providerReference: "fake_other",
        paymentId: "payment-1",
        status: PaymentStatus.CAPTURED,
      });

      await expect(
        provider.parseWebhook(signed(body), Buffer.from(body)),
      ).resolves.toEqual({
        providerReference: "fake_other",
        paymentId: "payment-1",
        status: PaymentStatus.CAPTURED,
      });
    });

    it("rejects a payment id that is not a string", async () => {
      const body = JSON.stringify({
        providerReference: "fake_other",
        paymentId: 42,
        status: PaymentStatus.CAPTURED,
      });

      await expect(
        provider.parseWebhook(signed(body), Buffer.from(body)),
      ).rejects.toThrow("mangler felt");
    });

    it("passes a failure reason through", async () => {
      const body = JSON.stringify({
        providerReference: "fake_other",
        status: PaymentStatus.FAILED,
        failureReason: "Card expired",
      });

      await expect(
        provider.parseWebhook(signed(body), Buffer.from(body)),
      ).resolves.toEqual({
        providerReference: "fake_other",
        status: PaymentStatus.FAILED,
        failureReason: "Card expired",
      });
    });

    it("rejects a missing signature", async () => {
      await expect(provider.parseWebhook({}, Buffer.from("{}"))).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it("rejects a signature made with another secret", async () => {
      const body = JSON.stringify({ providerReference: "x", status: "captured" });
      const other = new FakePaymentProvider("other-secret");

      await expect(
        provider.parseWebhook(
          { [FAKE_SIGNATURE_HEADER]: other.sign(body) },
          Buffer.from(body),
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("rejects a valid signature with trailing junk", async () => {
      const body = JSON.stringify({ providerReference: "x", status: "captured" });

      await expect(
        provider.parseWebhook(
          { [FAKE_SIGNATURE_HEADER]: `${provider.sign(body)}zzzz` },
          Buffer.from(body),
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("rejects a signature of the wrong length", async () => {
      await expect(
        provider.parseWebhook(
          { [FAKE_SIGNATURE_HEADER]: "abcd" },
          Buffer.from("{}"),
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("rejects a body that is not JSON", async () => {
      const body = "not json";
      await expect(
        provider.parseWebhook(signed(body), Buffer.from(body)),
      ).rejects.toThrow("Webhook-innholdet er ikke gyldig JSON");
    });

    it.each([
      ["null", "null"],
      ["missing reference", JSON.stringify({ status: "captured" })],
      ["unknown status", JSON.stringify({ providerReference: "x", status: "paid" })],
      [
        "non-string reason",
        JSON.stringify({ providerReference: "x", status: "failed", failureReason: 1 }),
      ],
    ])("rejects a body with %s", async (_label, body) => {
      await expect(
        provider.parseWebhook(signed(body), Buffer.from(body)),
      ).rejects.toThrow("Webhook-innholdet mangler felt");
    });
  });

  describe("error handling", () => {
    it("rejects with a wrapped Error when the work throws a non-Error value", async () => {
      const badRequest = {
        ...request(),
        customer: {
          firstName: "Kari",
          get phoneNumber(): string {
            // eslint-disable-next-line @typescript-eslint/only-throw-error -- simulates a non-Error throw
            throw "phone lookup failed";
          },
        },
      };

      const promise = provider.createPayment(badRequest);

      await expect(promise).rejects.toThrow("Fake payment provider failed");
      await expect(promise).rejects.toMatchObject({ cause: "phone lookup failed" });
    });
  });
});
