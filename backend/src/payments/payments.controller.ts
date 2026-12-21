import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  RawBodyRequest,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { Request } from "express";
import { SkipThrottle, Throttle } from "@nestjs/throttler";
import { PAYMENT_START_RATE_LIMIT } from "../config/rate-limits";
import { parseUuid } from "../config/validation";
import { ShopCodeGuard } from "../shops/guards/shop-code.guard";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";
import { UserRole } from "../users/entities/user.entity";
import { PaymentsService } from "./payments.service";
import { StartPaymentDto } from "./dto/start-payment.dto";
import { PaymentResponseDto } from "./dto/payment-response.dto";
import { WebhookHeaders } from "./payment-provider.interface";

interface RequestWithShop extends Request {
  shop?: ShopCode;
}

/** Printable ASCII, as Stripe and the IETF Idempotency-Key draft use; a UUID fits. */
const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7E]{1,255}$/;

@ApiTags("payments")
@Controller("payments")
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @Throttle(PAYMENT_START_RATE_LIMIT)
  @UseGuards(ShopCodeGuard)
  @ApiOperation({ summary: "Start an online-paid walk-in booking" })
  @ApiHeader({ name: "x-shop-code", required: true })
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description:
      "Unique per payment attempt (e.g. a UUID). Retrying with the same key returns the same payment; reusing it for a different request answers 422.",
  })
  @ApiOkResponse({ type: PaymentResponseDto })
  async start(
    @Body() dto: StartPaymentDto,
    @Req() request: RequestWithShop,
    @Headers("idempotency-key") idempotencyKey?: string,
  ): Promise<PaymentResponseDto> {
    if (!request.shop) {
      throw new BadRequestException("Salonginformasjon mangler");
    }
    if (idempotencyKey !== undefined && !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
      throw new BadRequestException(
        "Idempotency-Key må være 1–255 synlige ASCII-tegn",
      );
    }
    return this.paymentsService.startWalkInPayment(dto, request.shop, idempotencyKey);
  }

  @Get("booking/:bookingId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Latest payment for a booking (staff only)" })
  @ApiOkResponse({ type: PaymentResponseDto })
  async findForBooking(
    @Param("bookingId", parseUuid()) bookingId: string,
  ): Promise<PaymentResponseDto | null> {
    return this.paymentsService.findLatestForBooking(bookingId);
  }

  /**
   * Public on purpose: the customer's return page polls it. The id is an
   * unguessable UUID and the response carries no contact details.
   */
  @Get(":id")
  @ApiOperation({ summary: "Payment status (refreshed from the provider if still in flight)" })
  @ApiOkResponse({ type: PaymentResponseDto })
  async getStatus(
    @Param("id", parseUuid()) id: string,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.getStatus(id);
  }

  /** Not rate limited: providers retry and can send bursts; the signature check protects it. */
  @Post("webhook/:provider")
  @SkipThrottle()
  @HttpCode(200)
  @ApiOperation({ summary: "Provider webhook (signature verified by the provider adapter)" })
  async webhook(
    @Param("provider") provider: string,
    @Headers() headers: WebhookHeaders,
    @Req() request: RawBodyRequest<Request>,
  ): Promise<{ received: true }> {
    if (!request.rawBody) {
      throw new BadRequestException("Forespørselen mangler innhold");
    }
    await this.paymentsService.handleWebhook(provider, headers, request.rawBody);
    return { received: true };
  }
}
