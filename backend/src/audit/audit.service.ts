import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { isIP } from "node:net";
import { EntityManager, Repository } from "typeorm";
import { AuditAction, AuditEvent, AuditOutcome, AuditTargetType, IP_MAX_LENGTH } from "./audit-event.entity";
import { AuditPageDto, AuditQueryDto } from "./audit.dto";

export interface AuditEntry {
  action: AuditAction;
  /** Leave out before login and for commands run on the server. */
  actorId?: string;
  target?: { type: AuditTargetType; id: string };
  /** Default: success. */
  outcome?: AuditOutcome;
  /** Sign-in events only. */
  ip?: string;
}

/** Behind a wrongly configured proxy the address is whatever the client sent; keep only real ones. */
const validIp = (ip: string | undefined): string | null =>
  ip && isIP(ip) !== 0 && ip.length <= IP_MAX_LENGTH ? ip : null;

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditEvent)
    private readonly events: Repository<AuditEvent>,
  ) {}

  /** Pass the change's `manager`, so the change and its audit row are saved together or not at all. */
  async record(entry: AuditEntry, manager?: EntityManager): Promise<void> {
    const events = manager ? manager.getRepository(AuditEvent) : this.events;
    await events.insert({
      action: entry.action,
      actorId: entry.actorId ?? null,
      targetType: entry.target?.type ?? null,
      targetId: entry.target?.id ?? null,
      outcome: entry.outcome ?? "success",
      ip: validIp(entry.ip),
    });
  }

  /** Newest first. */
  async list({ page, pageSize }: AuditQueryDto): Promise<AuditPageDto> {
    const [items, total] = await this.events.findAndCount({
      order: { occurredAt: "DESC", id: "DESC" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { items, total, page, pageSize };
  }
}
