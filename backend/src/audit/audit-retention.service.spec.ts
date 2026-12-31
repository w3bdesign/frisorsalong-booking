import { Repository } from "typeorm";
import { AuditEvent } from "./audit-event.entity";
import { AuditRetentionService } from "./audit-retention.service";

describe("AuditRetentionService", () => {
  const builder = {
    delete: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    execute: jest.fn(),
  };
  const service = new AuditRetentionService({
    createQueryBuilder: () => builder,
  } as unknown as Repository<AuditEvent>);

  it("deletes events older than a year by the database's clock", async () => {
    builder.execute.mockResolvedValue({ affected: 3 });

    await expect(service.deleteOldEvents()).resolves.toBe(3);
    expect(builder.where).toHaveBeenCalledWith("occurred_at < now() - interval '365 days'");
  });

  it("reports zero when the driver gives no count", async () => {
    builder.execute.mockResolvedValue({});
    await expect(service.deleteOldEvents()).resolves.toBe(0);
  });
});
