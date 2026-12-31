import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuditEvent } from "./audit-event.entity";

/** The trigger in the AddAuditEvents migration enforces the same number; change both together. */
export const AUDIT_RETENTION_DAYS = 365;

@Injectable()
export class AuditRetentionService {
  private readonly logger = new Logger(AuditRetentionService.name);

  constructor(
    @InjectRepository(AuditEvent)
    private readonly events: Repository<AuditEvent>,
  ) {}

  /** Runs every night; returns how many events were deleted. */
  @Cron("0 45 3 * * *", { name: "audit-retention", timeZone: "Europe/Oslo" })
  async deleteOldEvents(): Promise<number> {
    // The database's clock, as in the trigger: a server clock ahead of it would make the delete fail.
    const result = await this.events
      .createQueryBuilder()
      .delete()
      .where(`occurred_at < now() - interval '${String(AUDIT_RETENTION_DAYS)} days'`)
      .execute();
    const count = result.affected ?? 0;
    this.logger.log(`Deleted ${String(count)} audit event(s) older than ${String(AUDIT_RETENTION_DAYS)} days`);
    return count;
  }
}
