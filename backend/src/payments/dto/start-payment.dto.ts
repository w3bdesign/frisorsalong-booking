import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

/** Walk-in details for an online-paid booking. The amount is never sent by the client. */
export class StartPaymentDto {
  @ApiProperty({ format: "uuid" })
  @IsNotEmpty()
  @IsUUID()
  serviceId!: string;

  @ApiProperty({ example: "Kari" })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  firstName!: string;

  @ApiPropertyOptional({ example: "+47 912 34 567" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phoneNumber?: string;
}
