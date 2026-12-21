import { Allow, IsOptional, IsEnum, IsString, IsDateString } from "class-validator";
import { Transform } from "class-transformer";
import { BookingStatus } from "../entities/booking.entity";

export class UpdateBookingDto {
  // Read-only display fields the admin edit form sends back. Accepted so the
  // request validates, but never applied (see BookingsService.update).
  @Allow()
  id?: string;

  @Allow()
  customerName?: string;

  @Allow()
  employeeName?: string;

  @Allow()
  serviceName?: string;

  @IsOptional()
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @IsEnum(BookingStatus)
  @Transform(({ value }: { value: string | undefined }) => {
    if (typeof value === 'string') {
      return value.toLowerCase();
    }
    return value;
  })
  status?: BookingStatus;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  cancellationReason?: string;
}
