import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  ValueTransformer,
} from "typeorm";
import { Booking } from "../../bookings/entities/booking.entity";

export enum PaymentStatus {
  PENDING = "pending",
  AUTHORIZED = "authorized",
  CAPTURED = "captured",
  FAILED = "failed",
  CANCELLED = "cancelled",
  REFUNDED = "refunded",
}

/** Postgres returns numeric columns as strings; expose them as numbers. */
export const decimalTransformer: ValueTransformer = {
  to: (value: number): number => value,
  from: (value: string | null): number | null =>
    value === null ? null : Number(value),
};

/** Unique index name, matched when a concurrent insert with the same key fails. */
export const PAYMENT_IDEMPOTENCY_KEY_INDEX = "UQ_payments_idempotency_key";

@Entity("payments")
export class Payment {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Booking, { nullable: false, onDelete: "CASCADE" })
  @JoinColumn({ name: "booking_id" })
  booking!: Booking;

  /** Name of the provider that handled the payment, e.g. "fake", "stripe", "vipps". */
  @Column({ type: "varchar", length: 50 })
  provider!: string;

  /** The provider's own id for the payment (Stripe session id, Vipps reference, ...). */
  @Index()
  @Column({
    name: "provider_reference",
    type: "varchar",
    length: 255,
    nullable: true,
  })
  providerReference!: string | null;

  @Column("decimal", {
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: number;

  @Column({ type: "char", length: 3, default: "NOK" })
  currency!: string;

  @Column({ type: "enum", enum: PaymentStatus, default: PaymentStatus.PENDING })
  status!: PaymentStatus;

  @Column({ name: "failure_reason", type: "text", nullable: true })
  failureReason!: string | null;

  /** Where the customer finishes paying, for redirect-based providers; returned again on retries. */
  @Column({ name: "redirect_url", type: "text", nullable: true })
  redirectUrl!: string | null;

  /** The client's `Idempotency-Key`: a repeated request returns this payment instead of creating another. */
  @Index(PAYMENT_IDEMPOTENCY_KEY_INDEX, { unique: true })
  @Column({ name: "idempotency_key", type: "varchar", length: 255, nullable: true })
  idempotencyKey!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
