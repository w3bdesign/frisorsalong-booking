import { Body, Controller, HttpCode, Ip, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { AUTH_RATE_LIMIT } from "../../config/rate-limits";
import { User } from "../../users/entities/user.entity";
import { AuthService } from "../auth.service";
import { GetUser } from "../decorators/get-user.decorator";
import { ConfirmMfaDto, MfaPasswordDto, VerifyMfaDto } from "../dto";
import { JwtAuthGuard } from "../guards/jwt-auth.guard";
import { AuthResponse } from "../interfaces/auth.interface";
import { MfaSetup } from "./mfa.service";

/** No RolesGuard here: it is closed until an admin has turned MFA on, which happens on these routes. */
@ApiTags("Authentication")
@Controller("auth/mfa")
@Throttle(AUTH_RATE_LIMIT)
export class MfaController {
  constructor(private readonly authService: AuthService) {}

  @Post("verify")
  @HttpCode(200)
  @ApiOperation({ summary: "Second login step: exchange the challenge and a code for a session" })
  @ApiResponse({ status: 200, description: "Signed in" })
  @ApiResponse({ status: 400, description: "Wrong or already used code" })
  @ApiResponse({ status: 401, description: "The challenge is invalid or has expired; log in again" })
  @ApiResponse({ status: 429, description: "Too many wrong codes" })
  verify(@Body() dto: VerifyMfaDto, @Ip() ip: string): Promise<AuthResponse> {
    return this.authService.verifyMfa(dto, ip);
  }

  @Post("setup")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create a secret for the signed-in user's authenticator app" })
  @ApiResponse({ status: 200, description: "Secret and otpauth link; MFA is off until confirmed" })
  @ApiResponse({ status: 409, description: "MFA is already on" })
  setup(@GetUser() user: User, @Body() dto: MfaPasswordDto): Promise<MfaSetup> {
    return this.authService.beginMfa(user.id, dto.currentPassword);
  }

  @Post("confirm")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Turn MFA on with a code from the app; other sessions are signed out" })
  @ApiResponse({ status: 200, description: "Recovery codes (shown once) and a new session token" })
  confirm(
    @GetUser() user: User,
    @Body() dto: ConfirmMfaDto,
  ): Promise<{ recoveryCodes: string[]; token: string }> {
    return this.authService.confirmMfa(user.id, dto.code);
  }

  @Post("disable")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Turn MFA off; admins must set it up again before using the admin routes" })
  @ApiResponse({ status: 204, description: "MFA is off" })
  disable(@GetUser() user: User, @Body() dto: MfaPasswordDto): Promise<void> {
    return this.authService.disableMfa(user.id, dto.currentPassword);
  }
}
