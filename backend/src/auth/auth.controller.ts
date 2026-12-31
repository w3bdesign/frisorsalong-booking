import { Controller, Post, Get, Ip, Patch, Body, UseGuards } from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
  getSchemaPath,
} from "@nestjs/swagger";
import { AuthService } from "./auth.service";
import { ChangePasswordDto, LoginDto, RegisterDto } from "./dto";
import { AuthResponse, MfaChallenge, UserResponse } from "./interfaces/auth.interface";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { GetUser } from "./decorators/get-user.decorator";
import { User } from "../users/entities/user.entity";
import { Throttle } from "@nestjs/throttler";
import { AUTH_RATE_LIMIT } from "../config/rate-limits";

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  @Throttle(AUTH_RATE_LIMIT)
  @ApiOperation({ summary: "Register a new user" })
  @ApiBody({ type: RegisterDto })
  @ApiResponse({
    status: 201,
    description: "User successfully registered",
    schema: {
      properties: {
        user: {
          $ref: getSchemaPath(RegisterDto),
          properties: {
            id: { type: "string" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        token: { type: "string" },
      },
    },
  })
  @ApiResponse({
    status: 409,
    description: "E-postadressen er allerede i bruk",
  })
  @ApiResponse({
    status: 429,
    description: "Too many attempts from this IP; try again in a minute",
  })
  @ApiResponse({
    status: 500,
    description: "Internal server error",
  })
  async register(@Body() registerDto: RegisterDto): Promise<AuthResponse> {
    return this.authService.register(registerDto);
  }

  @Post("login")
  @Throttle(AUTH_RATE_LIMIT)
  @ApiOperation({ summary: "Login user" })
  @ApiBody({ type: LoginDto })
  @ApiResponse({
    status: 200,
    description: "Signed in, or `mfaRequired` with a `challengeToken` for POST /auth/mfa/verify",
    schema: {
      properties: {
        user: {
          $ref: getSchemaPath(RegisterDto),
          properties: {
            id: { type: "string" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        token: { type: "string" },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: "Invalid credentials",
  })
  @ApiResponse({
    status: 429,
    description: "Too many attempts from this IP; try again in a minute",
  })
  @ApiResponse({
    status: 500,
    description: "Internal server error",
  })
  async login(@Body() loginDto: LoginDto, @Ip() ip: string): Promise<AuthResponse | MfaChallenge> {
    return this.authService.login(loginDto, ip);
  }

  @Get("profile")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get current user profile" })
  @ApiResponse({
    status: 200,
    description: "Returns the authenticated user's profile",
  })
  @ApiResponse({
    status: 401,
    description: "Unauthorized - invalid or expired token",
  })
  getProfile(@GetUser() user: UserResponse): UserResponse {
    // The JwtStrategy already validates the token and fetches user data.
    // The user object attached to the request does not contain the password.
    return user;
  }

  @Patch("password")
  @UseGuards(JwtAuthGuard)
  @Throttle(AUTH_RATE_LIMIT)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Change the signed-in user's own password" })
  @ApiBody({ type: ChangePasswordDto })
  @ApiResponse({
    status: 200,
    description: "Password changed; other sessions are signed out and this token replaces the caller's",
    schema: { properties: { token: { type: "string" } } },
  })
  @ApiResponse({ status: 400, description: "Wrong current password or invalid new password" })
  @ApiResponse({ status: 401, description: "Not signed in" })
  async changePassword(@GetUser() user: User, @Body() dto: ChangePasswordDto): Promise<{ token: string }> {
    return this.authService.changePassword(user.id, dto);
  }
}
