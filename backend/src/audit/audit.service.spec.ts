import { EntityManager, Repository } from "typeorm";
import { AuditEvent } from "./audit-event.entity";
import { AuditService } from "./audit.service";

describe("AuditService", () => {
  const events = { insert: jest.fn(), findAndCount: jest.fn() };
  const service = new AuditService(events as unknown as Repository<AuditEvent>);

  beforeEach(() => jest.clearAllMocks());

  it("saves a successful action with only what it was given", async () => {
    await service.record({ action: "login" });

    expect(events.insert).toHaveBeenCalledWith({
      action: "login",
      actorId: null,
      targetType: null,
      targetId: null,
      outcome: "success",
      ip: null,
    });
  });

  it("saves in the caller's transaction when given its manager", async () => {
    const insert = jest.fn();
    const getRepository = jest.fn(() => ({ insert }));

    await service.record(
      { action: "login.code", outcome: "failure", actorId: "admin-1", target: { type: "user", id: "user-1" }, ip: "192.0.2.1" },
      { getRepository } as unknown as EntityManager,
    );

    expect(getRepository).toHaveBeenCalledWith(AuditEvent);
    expect(insert).toHaveBeenCalledWith({
      action: "login.code",
      actorId: "admin-1",
      targetType: "user",
      targetId: "user-1",
      outcome: "failure",
      ip: "192.0.2.1",
    });
    expect(events.insert).not.toHaveBeenCalled();
  });

  it.each(["kari@salong.no", `fe80::1%${"x".repeat(60)}`])("does not save %s as an address", async (ip) => {
    await service.record({ action: "login", ip });
    expect(events.insert).toHaveBeenCalledWith(expect.objectContaining({ ip: null }));
  });

  it("lists one page, newest first", async () => {
    const items = [{ id: "event-1" }];
    events.findAndCount.mockResolvedValue([items, 41]);

    await expect(service.list({ page: 3, pageSize: 20 })).resolves.toEqual({ items, total: 41, page: 3, pageSize: 20 });
    expect(events.findAndCount).toHaveBeenCalledWith({
      order: { occurredAt: "DESC", id: "DESC" },
      skip: 40,
      take: 20,
    });
  });
});
