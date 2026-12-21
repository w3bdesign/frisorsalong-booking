import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron } from "@nestjs/schedule";
import { InjectRepository } from "@nestjs/typeorm";
import { LessThan, Like, Repository } from "typeorm";
import { User } from "./entities/user.entity";

/** Walk-ins keep their name and phone number this many days unless WALKIN_RETENTION_DAYS says otherwise. */
export const DEFAULT_WALKIN_RETENTION_DAYS = 30;

/** Email pattern of the temporary customers created for walk-ins (`BookingsService.createWalkIn`). */
const WALK_IN_EMAIL = String.raw`walkin\_%@temp.com`;

/**
 * GDPR storage limitation: walk-in customers are anonymised in place once
 * they are older than the retention period. The rows stay, so bookings,
 * orders and statistics keep their foreign keys; only the name, phone
 * number and email go.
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
    const result = await this.users
      .createQueryBuilder()
      .update(User)
      .set({
        firstName: "Anonym",
        phoneNumber: null,
        email: () => `'anonym_' || "id" || '@temp.com'`,
      })
      .where({ email: Like(WALK_IN_EMAIL), createdAt: LessThan(cutoff) })
      .execute();
    const count = result.affected ?? 0;
    this.logger.log(`Anonymised ${count} walk-in customer(s) older than ${cutoff.toISOString()}`);
    return count;
  }
}
