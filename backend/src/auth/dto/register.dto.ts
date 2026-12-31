import { ApiProperty } from "@nestjs/swagger";
import {
  IsEmail,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./password-rules";

export class RegisterDto {
  @ApiProperty({
    example: "user@example.com",
    description: "User email address",
  })
  @IsEmail({}, { message: "Vennligst oppgi en gyldig e-postadresse" })
  email!: string;

  @ApiProperty({
    example: "et-langt-passord",
    description: "User password (15–72 characters)",
  })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password!: string;

  @ApiProperty({
    example: "Ola",
    description: "User first name",
  })
  @IsString()
  firstName!: string;

  @ApiProperty({
    example: "Nordmann",
    description: "User last name",
  })
  @IsString()
  lastName!: string;
}
