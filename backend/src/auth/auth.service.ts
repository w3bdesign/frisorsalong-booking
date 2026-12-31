import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ConflictException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";

import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { AuditAction, AuditOutcome } from "../audit/audit-event.entity";
import { AuditService } from "../audit/audit.service";
import { UsersService } from "../users/users.service";
import { ChangePasswordDto, LoginDto, RegisterDto, VerifyMfaDto } from "./dto";
import {
  AuthResponse,
  JwtPayload,
  MfaChallenge,
  MfaChallengePayload,
  UserResponse,
} from "./interfaces/auth.interface";
import { LOCK_MINUTES, MfaService, MfaSetup } from "./mfa/mfa.service";
import { pendingSetup } from "./pending-setup";
import { User, UserRole } from "../users/entities/user.entity";

/** Time to find the phone and type the code. */
const CHALLENGE_LIFETIME = "5m";
const CHALLENGE_EXPIRED = "Innloggingen er utløpt. Logg inn på nytt.";

/** An explicit list, so a new column on User is private until it is added here. */
function toUserResponse(user: User, mfaEnabled: boolean): UserResponse {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    phoneNumber: user.phoneNumber,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    mfaEnabled,
    setupRequired: pendingSetup(user, mfaEnabled),
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mfaService: MfaService,
    private readonly audit: AuditService,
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

      return this.session(user, false);
    } catch (error: unknown) {
      if (error instanceof ConflictException) {
        throw error;
      }
      // Internal details (e.g. database errors) are logged, never sent to the client.
      this.logger.error("Registration failed", error instanceof Error ? error.stack : String(error));
      throw new InternalServerErrorException("Feil under registrering");
    }
  }

  async login(loginDto: LoginDto, ip?: string): Promise<AuthResponse | MfaChallenge> {
    try {
      const user = await this.usersService.findByEmail(loginDto.email);
      if (!user) {
        // The address that was tried is personal data, so the event only says that somebody tried.
        await this.audit.record({ action: "login", outcome: "failure", ip });
        throw new UnauthorizedException("Ugyldige innloggingsdetaljer");
      }

      const isPasswordValid = await bcrypt.compare(
        loginDto.password,
        user.password,
      );
      if (!isPasswordValid) {
        await this.recordSignIn(user, "login", "failure", ip);
        throw new UnauthorizedException("Ugyldige innloggingsdetaljer");
      }
      // Same answer as a wrong password: don't reveal that the account exists.
      if (await this.usersService.isDeactivatedEmployee(user.id)) {
        await this.recordSignIn(user, "login", "failure", ip);
        throw new UnauthorizedException("Ugyldige innloggingsdetaljer");
      }

      if (await this.mfaService.isEnabled(user.id)) {
        await this.recordSignIn(user, "login.challenge", "success", ip);
        return { mfaRequired: true, challengeToken: this.generateChallenge(user) };
      }
      await this.recordSignIn(user, "login", "success", ip);
      return this.session(user, false);
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error("Login failed", error instanceof Error ? error.stack : String(error));
      throw new InternalServerErrorException("Feil under innlogging");
    }
  }

  /**
   * Lets a signed-in user replace their own password. All earlier sessions
   * end; the returned token replaces the caller's own.
   */
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ token: string }> {
    await this.requirePassword(userId, dto.currentPassword, "password.change");
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException("Det nye passordet må være forskjellig fra det gamle");
    }
    // An update skips the entity's hashing hook, so hash here.
    const updated = await this.usersService.setPassword(userId, await bcrypt.hash(dto.newPassword, 10));
    return { token: this.generateToken(updated) };
  }

  /** Second login step: the challenge from `login` plus a code from the app (or a recovery code). */
  async verifyMfa(dto: VerifyMfaDto, ip?: string): Promise<AuthResponse> {
    const challenge = this.readChallenge(dto.challengeToken);
    const user = await this.usersService.findOne(challenge.sub);
    // The password was changed or the employee deactivated since the first step.
    if (challenge.ver !== user.tokenVersion || (await this.usersService.isDeactivatedEmployee(user.id))) {
      throw new UnauthorizedException(CHALLENGE_EXPIRED);
    }

    const result = await this.mfaService.check(user.id, dto.code);
    await this.recordSignIn(user, "login.code", result === "ok" ? "success" : "failure", ip);
    if (result === "locked") {
      throw new HttpException(
        `For mange feil koder. Prøv igjen om ${String(LOCK_MINUTES)} minutter.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (result === "invalid") {
      throw new BadRequestException("Koden er feil eller allerede brukt");
    }
    return this.session(user, true);
  }

  async beginMfa(userId: string, currentPassword: string): Promise<MfaSetup> {
    return this.mfaService.begin(await this.requirePassword(userId, currentPassword, "mfa.enable"));
  }

  async confirmMfa(userId: string, code: string): Promise<{ recoveryCodes: string[]; token: string }> {
    const recoveryCodes = await this.mfaService.confirm(userId, code);
    // Turning MFA on ended every session; this token replaces the caller's.
    return { recoveryCodes, token: this.generateToken(await this.usersService.findOne(userId)) };
  }

  async disableMfa(userId: string, currentPassword: string): Promise<void> {
    await this.requirePassword(userId, currentPassword, "mfa.disable");
    await this.mfaService.disable(userId);
  }

  /** Before the session exists there is no actor, only the account someone tries to open. */
  private recordSignIn(user: User, action: AuditAction, outcome: AuditOutcome, ip?: string): Promise<void> {
    return this.audit.record({ action, outcome, target: { type: "user", id: user.id }, ip });
  }

  /**
   * Answers 400, not 401, for a wrong password: a 401 would log the user out of
   * the admin panel. A wrong one is recorded as a failed `action`.
   */
  private async requirePassword(userId: string, password: string, action: AuditAction): Promise<User> {
    const user = await this.usersService.findOne(userId);
    if (!(await bcrypt.compare(password, user.password))) {
      await this.audit.record({
        action,
        outcome: "failure",
        actorId: userId,
        target: { type: "user", id: userId },
      });
      throw new BadRequestException("Det nåværende passordet er feil");
    }
    return user;
  }

  private session(user: User, mfaEnabled: boolean): AuthResponse {
    return { user: toUserResponse(user, mfaEnabled), token: this.generateToken(user) };
  }

  private generateChallenge(user: User): string {
    const payload: MfaChallengePayload = { sub: user.id, ver: user.tokenVersion, purpose: "mfa" };
    return this.jwtService.sign(payload, { expiresIn: CHALLENGE_LIFETIME });
  }

  private readChallenge(token: string): MfaChallengePayload {
    let payload: Partial<MfaChallengePayload>;
    try {
      payload = this.jwtService.verify<Partial<MfaChallengePayload>>(token);
    } catch {
      throw new UnauthorizedException(CHALLENGE_EXPIRED);
    }
    // A session token is signed with the same key but is not a challenge.
    if (payload.purpose !== "mfa") throw new UnauthorizedException(CHALLENGE_EXPIRED);
    return payload as MfaChallengePayload;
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
