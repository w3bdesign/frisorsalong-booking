import { User } from "../../users/entities/user.entity";
import { PendingSetup } from "../pending-setup";

export type UserResponse = Omit<
  User,
  "password" | "tokenVersion" | "mustChangePassword" | "hashPassword" | "validatePassword"
> & {
  mfaEnabled: boolean;
  /** The staff routes stay closed until this is null. */
  setupRequired: PendingSetup | null;
};

export interface AuthResponse {
  user: UserResponse;
  token: string;
}

/** The password was right, but the user must also enter a code (`POST /auth/mfa/verify`). */
export interface MfaChallenge {
  mfaRequired: true;
  challengeToken: string;
}

/** Content of a challenge token. It has no email, and JwtStrategy refuses any token with a purpose. */
export interface MfaChallengePayload {
  sub: string;
  ver: number;
  purpose: "mfa";
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  /** `User.tokenVersion` when the token was issued. */
  ver: number;
}
