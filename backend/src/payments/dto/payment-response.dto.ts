import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { BookingStatus } from "../../bookings/entities/booking.entity";
import { Payment, PaymentStatus } from "../entities/payment.entity";
import { isFinalPaymentStatus } from "../payment-status";

export class PaymentBookingSummaryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: BookingStatus })
  status!: BookingStatus;

  @ApiProperty({ example: "Standard Klipp" })
  serviceName!: string;

  @ApiProperty({ example: "Kari" })
  firstName!: string;
}

/** What the public payment endpoints return. Deliberately excludes contact details. */
export class PaymentResponseDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: PaymentStatus })
  status!: PaymentStatus;

  @ApiProperty({ example: 299 })
  amount!: number;

  @ApiProperty({ example: "NOK" })
  currency!: string;

  @ApiProperty({ example: "fake" })
  provider!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  failureReason!: string | null;

  @ApiPropertyOptional({
    description:
      "Present while the payment is in flight and the customer must finish it on the provider's page.",
  })
  redirectUrl?: string;

  @ApiProperty({ type: PaymentBookingSummaryDto })
  booking!: PaymentBookingSummaryDto;

  static fromEntity(payment: Payment): PaymentResponseDto {
    const dto = new PaymentResponseDto();
    dto.id = payment.id;
    dto.status = payment.status;
    dto.amount = payment.amount;
    dto.currency = payment.currency;
    dto.provider = payment.provider;
    dto.failureReason = payment.failureReason;
    if (payment.redirectUrl && !isFinalPaymentStatus(payment.status)) {
      dto.redirectUrl = payment.redirectUrl;
    }
    dto.booking = {
      id: payment.booking.id,
      status: payment.booking.status,
      serviceName: payment.booking.service.name,
      firstName: payment.booking.customer.firstName,
    };
    return dto;
  }
}
