import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

/** What a walk-in customer fills in to join the queue. The price is never sent by the client. */
export class JoinQueueDto {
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
