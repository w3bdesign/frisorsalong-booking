import { ApiProperty } from "@nestjs/swagger";
import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

export type AuditAction =
  | "login"
  | "login.challenge"
  | "login.code"
  | "mfa.enable"
  | "mfa.disable"
  | "mfa.reset"
  | "password.change"
  | "password.reset"
  | "employee.create"
  | "employee.update"
  | "employee.deactivate"
  | "employee.restore"
  | "shop_settings.update"
  | "booking.update"
  | "booking.cancel"
  | "order.create";

export const IP_MAX_LENGTH = 45;

export type AuditOutcome = "success" | "failure";
export type AuditTargetType = "user" | "employee" | "shop" | "booking" | "order";

/**
 * Who did what, and when. Holds ids only: no names, emails, phone numbers or
 * changed values. A database trigger refuses updates, and deletes of rows
 * younger than AUDIT_RETENTION_DAYS. There are no foreign keys, so the history
 * outlives the rows it is about.
 */
@Entity("audit_events")
export class AuditEvent {
  @ApiProperty()
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  /** Not now(): events saved in one transaction must keep their order. */
  @ApiProperty()
  @Index("IDX_audit_events_occurred_at")
  @Column({ name: "occurred_at", type: "timestamptz", default: () => "clock_timestamp()" })
  occurredAt!: Date;

  /** The signed-in user; null before login and for commands run on the server. */
  @ApiProperty({ type: String, nullable: true })
  @Column({ name: "actor_id", type: "uuid", nullable: true })
  actorId!: string | null;

  @ApiProperty({ type: String })
  @Column({ type: "varchar", length: 50 })
  action!: AuditAction;

  @ApiProperty({ type: String, nullable: true })
  @Column({ name: "target_type", type: "varchar", length: 20, nullable: true })
  targetType!: AuditTargetType | null;

  @ApiProperty({ type: String, nullable: true })
  @Column({ name: "target_id", type: "uuid", nullable: true })
  targetId!: string | null;

  @ApiProperty({ enum: ["success", "failure"] })
  @Column({ type: "varchar", length: 10 })
  outcome!: AuditOutcome;

  /** Only for sign-in events. */
  @ApiProperty({ type: String, nullable: true })
  @Column({ type: "varchar", length: IP_MAX_LENGTH, nullable: true })
  ip!: string | null;
}
