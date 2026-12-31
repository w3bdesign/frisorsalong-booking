import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./password-rules";

export class ChangePasswordDto {
  @ApiProperty({ description: "The password the user logs in with now" })
  @IsString()
  @MinLength(1)
  currentPassword!: string;

  @ApiProperty({ description: "The new password (15–72 characters)" })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword!: string;
}
