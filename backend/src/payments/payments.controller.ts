import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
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

@ApiTags("payments")
@Controller("payments")
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @UseGuards(ShopCodeGuard)
  @ApiOperation({ summary: "Start an online-paid walk-in booking" })
  @ApiHeader({ name: "x-shop-code", required: true })
  @ApiOkResponse({ type: PaymentResponseDto })
  async start(
    @Body() dto: StartPaymentDto,
    @Req() request: RequestWithShop,
  ): Promise<PaymentResponseDto> {
    if (!request.shop) {
      throw new BadRequestException("Shop information is required");
    }
    return this.paymentsService.startWalkInPayment(dto, request.shop);
  }

  @Get("booking/:bookingId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Latest payment for a booking (staff only)" })
  @ApiOkResponse({ type: PaymentResponseDto })
  async findForBooking(
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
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
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.getStatus(id);
  }

  @Post("webhook/:provider")
  @HttpCode(200)
  @ApiOperation({ summary: "Provider webhook (signature verified by the provider adapter)" })
  async webhook(
    @Param("provider") provider: string,
    @Headers() headers: WebhookHeaders,
    @Req() request: RawBodyRequest<Request>,
  ): Promise<{ received: true }> {
    if (!request.rawBody) {
      throw new BadRequestException("Missing request body");
    }
    await this.paymentsService.handleWebhook(provider, headers, request.rawBody);
    return { received: true };
  }
}
