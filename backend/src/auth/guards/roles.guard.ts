import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { User, UserRole } from "../../users/entities/user.entity";
import { Request } from "express";
import { PendingSetup } from "../pending-setup";

/** `code` is for API clients; the message is for people. */
const SETUP_REQUIRED: Readonly<Record<PendingSetup, { code: string; message: string }>> = {
  password: { code: "PASSWORD_CHANGE_REQUIRED", message: "Du må bytte det midlertidige passordet først" },
  mfa: { code: "MFA_SETUP_REQUIRED", message: "Du må slå på totrinnsinnlogging først" },
};

interface RequestWithUser extends Request {
  /** Set by the JWT guard; missing when the route is not authenticated. */
  user?: User & { setupRequired?: PendingSetup | null };
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[] | undefined>(
      "roles",
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    if (!user?.role) {
      return false;
    }

    // Ensure user.role is a valid UserRole
    if (!(Object.values(UserRole) as string[]).includes(user.role)) {
      return false;
    }

    if (!requiredRoles.includes(user.role)) {
      return false;
    }

    // Password, MFA and profile routes only use JwtAuthGuard, so the user can finish the setup.
    if (user.setupRequired) {
      throw new ForbiddenException({ statusCode: 403, ...SETUP_REQUIRED[user.setupRequired] });
    }
    return true;
  }
}
