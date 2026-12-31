import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron } from "@nestjs/schedule";
import { InjectRepository } from "@nestjs/typeorm";
import { LessThan, Like, Repository } from "typeorm";
import { Booking } from "../bookings/entities/booking.entity";
import { User } from "./entities/user.entity";

/** Walk-ins keep their name and phone number this many days unless WALKIN_RETENTION_DAYS says otherwise. */
export const DEFAULT_WALKIN_RETENTION_DAYS = 30;

/** Email pattern of the temporary customers created for walk-ins (`BookingsService.createWalkIn`). */
const WALK_IN_EMAIL = String.raw`walkin\_%@temp.com`;
/** The same customers after anonymisation. */
const ANONYMOUS_EMAIL = String.raw`anonym\_%@temp.com`;

/**
 * GDPR storage limitation: walk-in customers are anonymised in place once
 * they are older than the retention period. The rows stay, so bookings,
 * orders and statistics keep their foreign keys; the name, phone number and
 * email go, and so do the booking's notes and cancellation reason, where staff
 * can have written anything.
 */
@Injectable()
export class WalkInRetentionService {
  private readonly logger = new Logger(WalkInRetentionService.name);

  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly config: ConfigService,
  ) {}

  /** Validated at startup (`validateEnv`) as a whole number of days. */
  retentionDays(): number {
    const value = this.config.get<string>("WALKIN_RETENTION_DAYS");
    return value ? Number(value) : DEFAULT_WALKIN_RETENTION_DAYS;
  }

  /** Runs every night; returns how many walk-ins were anonymised. */
  @Cron("0 30 3 * * *", { name: "walk-in-retention", timeZone: "Europe/Oslo" })
  async anonymiseOldWalkIns(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - this.retentionDays() * 24 * 60 * 60 * 1000);
    const count = await this.users.manager.transaction(async (manager) => {
      const result = await manager
        .createQueryBuilder()
        .update(User)
        .set({
          firstName: "Anonym",
          phoneNumber: null,
          email: () => `'anonym_' || "id" || '@temp.com'`,
        })
        .where({ email: Like(WALK_IN_EMAIL), createdAt: LessThan(cutoff) })
        .execute();
      // Also customers anonymised earlier: staff can add a note to an old booking.
      await manager
        .createQueryBuilder()
        .update(Booking)
        .set({ notes: () => "NULL", cancellationReason: () => "NULL" })
        .where(
          `customer_id IN (SELECT id FROM users
            WHERE (email LIKE :walkIn OR email LIKE :anonymous) AND "createdAt" < :cutoff)`,
          { walkIn: WALK_IN_EMAIL, anonymous: ANONYMOUS_EMAIL, cutoff },
        )
        .andWhere(`(notes IS NOT NULL OR "cancellationReason" IS NOT NULL)`)
        .execute();
      return result.affected ?? 0;
    });
    this.logger.log(`Anonymised ${count} walk-in customer(s) older than ${cutoff.toISOString()}`);
    return count;
  }
}
