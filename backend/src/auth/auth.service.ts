import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ConflictException,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";

import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { UsersService } from "../users/users.service";
import { ChangePasswordDto, LoginDto, RegisterDto } from "./dto";
import { AuthResponse, JwtPayload, UserResponse } from "./interfaces/auth.interface";
import { User, UserRole } from "../users/entities/user.entity";

/** An explicit list, so a new column on User is private until it is added here. */
function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    phoneNumber: user.phoneNumber,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto): Promise<AuthResponse> {
    try {
      const existingUser = await this.usersService.findByEmail(
        registerDto.email,
      );
      if (existingUser) {
        throw new ConflictException("E-postadressen er allerede i bruk");
      }

      const hashedPassword = await bcrypt.hash(registerDto.password, 10);
      // Self-registration always creates a customer; staff accounts are created by an admin.
      const user = await this.usersService.create({
        ...registerDto,
        password: hashedPassword,
        role: UserRole.CUSTOMER,
      });

      const token = this.generateToken(user);

      return {
        user: toUserResponse(user),
        token,
      };
    } catch (error: unknown) {
      if (error instanceof ConflictException) {
        throw error;
      }
      // Internal details (e.g. database errors) are logged, never sent to the client.
      this.logger.error("Registration failed", error instanceof Error ? error.stack : String(error));
      throw new InternalServerErrorException("Feil under registrering");
    }
  }

  async login(loginDto: LoginDto): Promise<AuthResponse> {
    try {
      const user = await this.usersService.findByEmail(loginDto.email);
      if (!user) {
        throw new UnauthorizedException("Ugyldige innloggingsdetaljer");
      }

      const isPasswordValid = await bcrypt.compare(
        loginDto.password,
        user.password,
      );
      if (!isPasswordValid) {
        throw new UnauthorizedException("Ugyldige innloggingsdetaljer");
      }
      // Same answer as a wrong password: don't reveal that the account exists.
      if (await this.usersService.isDeactivatedEmployee(user.id)) {
        throw new UnauthorizedException("Ugyldige innloggingsdetaljer");
      }

      const token = this.generateToken(user);

      return {
        user: toUserResponse(user),
        token,
      };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error("Login failed", error instanceof Error ? error.stack : String(error));
      throw new InternalServerErrorException("Feil under innlogging");
    }
  }

  /**
   * Lets a signed-in user replace their own password. A wrong current
   * password answers 400, not 401: a 401 would log the staff member out of
   * the admin panel. All earlier sessions end; the returned token replaces the
   * caller's own.
   */
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ token: string }> {
    const user = await this.usersService.findOne(userId);
    if (!(await bcrypt.compare(dto.currentPassword, user.password))) {
      throw new BadRequestException("Det nåværende passordet er feil");
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException("Det nye passordet må være forskjellig fra det gamle");
    }
    // An update skips the entity's hashing hook, so hash here.
    const updated = await this.usersService.setPassword(userId, await bcrypt.hash(dto.newPassword, 10));
    return { token: this.generateToken(updated) };
  }

  private generateToken(user: User): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      ver: user.tokenVersion,
    };

    const token: string = this.jwtService.sign(payload);
    return token;
  }
}
