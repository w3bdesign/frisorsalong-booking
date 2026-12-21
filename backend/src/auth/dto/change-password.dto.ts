import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class ChangePasswordDto {
  @ApiProperty({ description: "The password the user logs in with now" })
  @IsString()
  @MinLength(1)
  currentPassword!: string;

  @ApiProperty({ description: "The new password (8–72 characters)" })
  @IsString()
  @MinLength(8)
  // bcrypt ignores everything after 72 bytes.
  @MaxLength(72)
  newPassword!: string;
}
