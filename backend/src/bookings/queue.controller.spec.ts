import { BadRequestException } from "@nestjs/common";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { RequestWithShop } from "../shops/guards/shop-code.guard";
import { BookingsService } from "./bookings.service";
import { QueueTicketDto } from "./dto/queue-ticket.dto";
import { QueueController } from "./queue.controller";

describe("QueueController", () => {
  const ticket = { id: "booking-1", position: 1 } as QueueTicketDto;
  const bookingsService = {
    joinQueue: jest.fn().mockResolvedValue(ticket),
    getQueueTicket: jest.fn().mockResolvedValue(ticket),
  };
  const controller = new QueueController(bookingsService as unknown as BookingsService);
  const dto = { serviceId: "service-1", firstName: "Kari" };
  const shop = { code: "SHOP123" } as ShopCode;
  const withShop = { shop } as RequestWithShop;

  beforeEach(() => jest.clearAllMocks());

  it("joins the queue for the request's shop", async () => {
    await expect(controller.join(dto, withShop)).resolves.toBe(ticket);
    expect(bookingsService.joinQueue).toHaveBeenCalledWith(dto, shop, undefined);
  });

  it("passes a valid idempotency key through", async () => {
    await controller.join(dto, withShop, "key-1");
    expect(bookingsService.joinQueue).toHaveBeenCalledWith(dto, shop, "key-1");
  });

  it("rejects a malformed idempotency key", () => {
    expect(() => controller.join(dto, withShop, "a b")).toThrow(BadRequestException);
    expect(bookingsService.joinQueue).not.toHaveBeenCalled();
  });

  it("requires shop information", () => {
    expect(() => controller.join(dto, {} as RequestWithShop)).toThrow(BadRequestException);
  });

  it("returns a ticket by id", async () => {
    await expect(controller.ticket("booking-1")).resolves.toBe(ticket);
    expect(bookingsService.getQueueTicket).toHaveBeenCalledWith("booking-1");
  });
});
