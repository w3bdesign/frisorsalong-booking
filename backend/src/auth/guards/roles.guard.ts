import { Injectable, CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { User, UserRole } from "../../users/entities/user.entity";
import { Request } from "express";

interface RequestWithUser extends Request {
  /** Set by the JWT guard; missing when the route is not authenticated. */
  user?: User;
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

    return requiredRoles.includes(user.role);
  }
}
