import { IsNotEmpty, IsUUID, IsString, IsOptional } from "class-validator";

export class CreateWalkInBookingDto {
  @IsNotEmpty()
  @IsUUID()
  serviceId!: string;

  @IsNotEmpty()
  @IsString()
  firstName!: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;
}
