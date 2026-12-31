import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class ConfirmMfaDto {
  @ApiProperty({ description: "Six-digit code from the authenticator app" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;
}

export class VerifyMfaDto {
  @ApiProperty({ description: "`challengeToken` from the login response" })
  @IsString()
  @IsNotEmpty()
  challengeToken!: string;

  @ApiProperty({ description: "Code from the authenticator app, or a recovery code" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;
}

export class MfaPasswordDto {
  @ApiProperty({ description: "The user's current password" })
  @IsString()
  @IsNotEmpty()
  currentPassword!: string;
}
