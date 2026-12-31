import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
import { DEFAULT_OPENING_HOURS, OpeningHours } from "../opening-hours";

@Entity("shop_codes")
export class ShopCode {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ unique: true })
  code!: string;

  @Column({ name: "shop_name" })
  shopName!: string;

  @Column({ default: true, name: "is_active" })
  isActive!: boolean;

  @Column({ type: "int", default: 100, name: "daily_booking_limit" })
  dailyBookingLimit!: number;

  @Column({ type: "timestamptz", nullable: true, name: "last_booking_time" })
  lastBookingTime!: Date | null;

  @Column({ type: "int", default: 0, name: "today_booking_count" })
  todayBookingCount!: number;

  /** Hours per weekday (Oslo time); null = closed that day. */
  @Column({ type: "jsonb", name: "opening_hours", default: JSON.stringify(DEFAULT_OPENING_HOURS) })
  openingHours!: OpeningHours;

  /** Holidays and other closed days, as YYYY-MM-DD. */
  @Column({ type: "jsonb", name: "closed_dates", default: "[]" })
  closedDates!: string[];

  /** Walk-ins stop this many minutes before closing. */
  @Column({ type: "int", name: "last_join_minutes_before_close", default: 30 })
  lastJoinMinutesBeforeClose!: number;

  /** Who customers ask about their data, shown on the public privacy page; empty = ask in the salon. */
  @Column({ type: "varchar", length: 200, name: "privacy_contact", default: "" })
  privacyContact!: string;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
