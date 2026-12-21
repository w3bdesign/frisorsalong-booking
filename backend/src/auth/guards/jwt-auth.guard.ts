import { Injectable, ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { User } from "../../users/entities/user.entity";
import { Request } from "express";
import { Observable } from 'rxjs';

interface JwtError extends Error {
  name: 'JsonWebTokenError' | 'TokenExpiredError';
}

@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  // Never log tokens or users here: logs must not hold credentials or personal data.
  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;

    // Check if Authorization header exists and is properly formatted
    if (!authHeader) {
      throw new UnauthorizedException('Authorization-header mangler');
    }

    if (typeof authHeader !== 'string') {
      throw new UnauthorizedException('Ugyldig format på Authorization-header');
    }

    if (!authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authorization-header må starte med "Bearer "');
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Ugyldig format på Authorization-header');
    }

    const [, token] = parts;
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedException('Token mangler');
    }

    return super.canActivate(context);
  }

  handleRequest<TUser = User>(
    err: Error | null,
    user: TUser | false,
    info: JwtError | null
  ): TUser {
    // Handle specific JWT errors
    if (info instanceof Error) {
      switch (info.name) {
        case 'JsonWebTokenError':
          throw new UnauthorizedException('Ugyldig tokenformat');
        case 'TokenExpiredError':
          throw new UnauthorizedException('Tokenet har utløpt');
      }
    }

    if (err) {
      throw err instanceof Error ? err : new UnauthorizedException(String(err));
    }

    if (!user) {
      throw new UnauthorizedException('Brukeren er ikke autentisert');
    }

    return user;
  }
}
