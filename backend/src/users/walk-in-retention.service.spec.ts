import { ConfigService } from "@nestjs/config";
import { Repository } from "typeorm";
import { Booking } from "../bookings/entities/booking.entity";
import { User } from "./entities/user.entity";
import { DEFAULT_WALKIN_RETENTION_DAYS, WalkInRetentionService } from "./walk-in-retention.service";

describe("WalkInRetentionService", () => {
  const now = new Date("2026-03-31T10:00:00Z");
  let builder: Record<string, jest.Mock>;
  let bookings: Record<string, jest.Mock>;
  let users: Repository<User>;

  const service = (days?: string) =>
    new WalkInRetentionService(users, { get: jest.fn().mockReturnValue(days) } as unknown as ConfigService);

  beforeEach(() => {
    bookings = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      execute: jest.fn(),
    };
    builder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 3 }),
    };
    // The first statement is for the customers, the second for their bookings.
    const manager = { createQueryBuilder: jest.fn().mockReturnValueOnce(builder).mockReturnValueOnce(bookings) };
    users = {
      manager: { transaction: (work: (value: typeof manager) => unknown) => work(manager) },
    } as unknown as Repository<User>;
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

  it("clears what staff wrote on their bookings, also for customers anonymised earlier", async () => {
    await service("10").anonymiseOldWalkIns(now);

    expect(bookings.update).toHaveBeenCalledWith(Booking);
    const [[values]] = bookings.set.mock.calls as [[ { notes: () => string; cancellationReason: () => string }]];
    expect([values.notes(), values.cancellationReason()]).toEqual(["NULL", "NULL"]);
    expect(bookings.where).toHaveBeenCalledWith(expect.stringContaining("customer_id IN"), {
      walkIn: String.raw`walkin\_%@temp.com`,
      anonymous: String.raw`anonym\_%@temp.com`,
      cutoff: new Date("2026-03-21T10:00:00Z"),
    });
    expect(bookings.execute).toHaveBeenCalled();
  });

  it("reports zero when nothing matched or the driver gives no count", async () => {
    builder.execute.mockResolvedValue({});
    await expect(service().anonymiseOldWalkIns()).resolves.toBe(0);
  });
});
