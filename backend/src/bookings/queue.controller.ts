import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { BookingsService } from "./bookings.service";
import { JoinQueueDto } from "./dto/join-queue.dto";
import { QueueTicketDto } from "./dto/queue-ticket.dto";
import { ShopCodeGuard, RequestWithShop } from "../shops/guards/shop-code.guard";
import { PaymentModeGuard } from "../config/payment-mode";
import { QUEUE_JOIN_RATE_LIMIT } from "../config/rate-limits";
import { parseUuid } from "../config/validation";
import { assertIdempotencyKey } from "../shared/idempotency";

/** Walk-in customers who pay at the counter join the queue here (PAYMENT_MODE=in_salon). */
@ApiTags("queue")
@Controller("queue")
export class QueueController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @Throttle(QUEUE_JOIN_RATE_LIMIT)
  // The mode guard runs first, so a request in the wrong mode never reaches the shop code.
  @UseGuards(PaymentModeGuard("in_salon"), ShopCodeGuard)
  @ApiOperation({ summary: "Join today's queue and pay at the counter" })
  @ApiHeader({ name: "x-shop-code", required: true })
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description: "Unique per attempt (e.g. a UUID). A retry with the same key returns the same place in the queue.",
  })
  @ApiOkResponse({ type: QueueTicketDto })
  join(
    @Body() dto: JoinQueueDto,
    @Req() request: RequestWithShop,
    @Headers("idempotency-key") idempotencyKey?: string,
  ): Promise<QueueTicketDto> {
    if (!request.shop) {
      throw new BadRequestException("Salonginformasjon mangler");
    }
    assertIdempotencyKey(idempotencyKey);
    return this.bookingsService.joinQueue(dto, request.shop, idempotencyKey);
  }

  /**
   * Public on purpose: the confirmation page polls it. The id is an unguessable
   * UUID and the ticket carries the first name only. No shop code guard, since
   * that would count polling against the daily limit.
   */
  @Get(":id")
  @ApiOperation({ summary: "A customer's current place in the queue" })
  @ApiOkResponse({ type: QueueTicketDto })
  ticket(@Param("id", parseUuid()) id: string): Promise<QueueTicketDto> {
    return this.bookingsService.getQueueTicket(id);
  }
}
