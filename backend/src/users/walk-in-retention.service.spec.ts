import { ConfigService } from "@nestjs/config";
import { Repository } from "typeorm";
import { User } from "./entities/user.entity";
import { DEFAULT_WALKIN_RETENTION_DAYS, WalkInRetentionService } from "./walk-in-retention.service";

describe("WalkInRetentionService", () => {
  const now = new Date("2026-03-31T10:00:00Z");
  let builder: Record<string, jest.Mock>;
  let users: Repository<User>;

  const service = (days?: string) =>
    new WalkInRetentionService(users, { get: jest.fn().mockReturnValue(days) } as unknown as ConfigService);

  beforeEach(() => {
    builder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 3 }),
    };
    users = { createQueryBuilder: jest.fn(() => builder) } as unknown as Repository<User>;
  });

  it("keeps walk-ins for 30 days by default", () => {
    expect(service().retentionDays()).toBe(DEFAULT_WALKIN_RETENTION_DAYS);
    expect(service("60").retentionDays()).toBe(60);
  });

  it("anonymises walk-ins older than the retention period", async () => {
    await expect(service("10").anonymiseOldWalkIns(now)).resolves.toBe(3);

    const [[values]] = builder.set.mock.calls as [[ { firstName: string; phoneNumber: null; email: () => string }]];
    expect(values.firstName).toBe("Anonym");
    expect(values.phoneNumber).toBeNull();
    expect(values.email()).toBe(`'anonym_' || "id" || '@temp.com'`);

    const [[where]] = builder.where.mock.calls as [[ { email: { value: string }; createdAt: { value: Date } }]];
    expect(where.email.value).toBe(String.raw`walkin\_%@temp.com`);
    expect(where.createdAt.value).toEqual(new Date("2026-03-21T10:00:00Z"));
  });

  it("reports zero when nothing matched or the driver gives no count", async () => {
    builder.execute.mockResolvedValue({});
    await expect(service().anonymiseOldWalkIns()).resolves.toBe(0);
  });
});
