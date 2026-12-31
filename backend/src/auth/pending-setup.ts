import { User, UserRole } from "../users/entities/user.entity";

/** What a user must finish before the staff routes open; the frontend sends them to that page. */
export type PendingSetup = "password" | "mfa";

/** Temporary passwords must be replaced first; then admins must turn on MFA. */
export function pendingSetup(
  user: Pick<User, "role" | "mustChangePassword">,
  mfaEnabled: boolean,
): PendingSetup | null {
  if (user.mustChangePassword) return "password";
  if (user.role === UserRole.ADMIN && !mfaEnabled) return "mfa";
  return null;
}
