import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { User } from "../../users/entities/user.entity";
import { UsersService } from "../../users/users.service";

interface JwtPayload {
  sub: string;
  email: string;
  /** `User.tokenVersion` when the token was issued; missing in tokens from before it existed. */
  ver?: number;
  iat?: number;
  exp?: number;
}

interface SafeUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly usersService: UsersService,
  ) {
    const jwtSecret = configService.get<string>("JWT_SECRET");
    if (!jwtSecret) {
      throw new Error("JWT_SECRET is not configured");
    }

    const jwtExtractor = ExtractJwt.fromAuthHeaderAsBearerToken();

    super({
      jwtFromRequest: jwtExtractor,
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  // Never log tokens, headers or user data here: logs must not hold credentials or personal data.
  async validate(payload: JwtPayload): Promise<SafeUser> {
    try {
      if (!this.isValidPayload(payload)) {
        throw new UnauthorizedException("Ugyldig innhold i token");
      }

      const user = await this.usersRepository.findOne({
        where: { id: payload.sub },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, tokenVersion: true },
      });

      if (!user) {
        throw new UnauthorizedException("Fant ikke brukeren");
      }

      if (!this.isValidUser(user)) {
        throw new UnauthorizedException("Ugyldige brukerdata");
      }

      // The password was changed or reset after this token was issued.
      if (payload.ver !== user.tokenVersion) {
        throw new UnauthorizedException("Økten er avsluttet. Logg inn på nytt.");
      }

      if (await this.usersService.isDeactivatedEmployee(user.id)) {
        throw new UnauthorizedException("Kontoen er deaktivert");
      }

      // Return a plain object instead of the entity
      return {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      // Unexpected failures (e.g. the database) are logged here, never sent to the client.
      this.logger.error("Token validation failed", error instanceof Error ? error.stack : String(error));
      throw new UnauthorizedException("Validering av token feilet");
    }
  }

  private isValidPayload(payload: unknown): payload is JwtPayload {
    return (
      typeof payload === 'object' &&
      payload !== null &&
      typeof (payload as JwtPayload).sub === 'string' &&
      typeof (payload as JwtPayload).email === 'string'
    );
  }

  private isValidUser(user: unknown): user is SafeUser {
    return (
      typeof user === 'object' &&
      user !== null &&
      typeof (user as SafeUser).id === 'string' &&
      typeof (user as SafeUser).email === 'string' &&
      typeof (user as SafeUser).firstName === 'string' &&
      typeof (user as SafeUser).lastName === 'string' &&
      typeof (user as SafeUser).role === 'string'
    );
  }
}
