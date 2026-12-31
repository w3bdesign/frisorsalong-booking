import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsNotEmpty, IsString } from "class-validator";

export class LoginDto {
  @ApiProperty({
    example: "user@example.com",
    description: "User email address",
  })
  @IsEmail({}, { message: "Vennligst oppgi en gyldig e-postadresse" })
  email!: string;

  @ApiProperty({
    example: "et-langt-passord",
    description: "User password",
  })
  @IsString()
  @IsNotEmpty()
  password!: string;
}
