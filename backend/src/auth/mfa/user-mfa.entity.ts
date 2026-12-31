import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from "typeorm";
import { User } from "../../users/entities/user.entity";

/**
 * A user's authenticator app. Its own table, so the secret never travels with
 * `User`; no controller returns this entity.
 */
@Entity("user_mfa")
export class UserMfa {
  @PrimaryColumn({ name: "user_id", type: "uuid" })
  userId!: string;

  @OneToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user?: User;

  /** Encrypted with MFA_ENCRYPTION_KEY (`secret-box.ts`). */
  @Column({ type: "text" })
  secret!: string;

  /** Null until the user has proved the app works by entering a code. */
  @Column({ name: "enabled_at", type: "timestamptz", nullable: true })
  enabledAt!: Date | null;

  @Column({ name: "last_used_step", type: "integer", nullable: true })
  lastUsedStep!: number | null;

  /** SHA-256 hashes; a code is removed when it is used. */
  @Column({ name: "recovery_codes", type: "text", array: true, default: [] })
  recoveryCodes!: string[];

  @Column({ name: "failed_attempts", type: "integer", default: 0 })
  failedAttempts!: number;

  @Column({ name: "locked_until", type: "timestamptz", nullable: true })
  lockedUntil!: Date | null;
}
