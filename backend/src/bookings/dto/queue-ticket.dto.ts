import { ApiProperty } from "@nestjs/swagger";
import { BookingStatus } from "../entities/booking.entity";

/**
 * A customer's place in today's queue. Public (the confirmation page polls it by
 * the unguessable booking id), so it carries the first name only.
 */
export class QueueTicketDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "Kari" })
  firstName!: string;

  @ApiProperty({ example: "Standardklipp" })
  serviceName!: string;

  @ApiProperty({ enum: BookingStatus })
  status!: BookingStatus;

  @ApiProperty({ nullable: true, type: Number, example: 2, description: "1 = next in line; null when no longer in the queue" })
  position!: number | null;

  @ApiProperty({ nullable: true, type: Number, example: 20, description: "Minutes; null when no longer in the queue" })
  estimatedWaitingTime!: number | null;
}
