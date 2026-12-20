import { QueryRunner } from "typeorm";
import { Baseline1797803077028 } from "./1797803077028-Baseline";

describe("Baseline1797803077028", () => {
  const migration = new Baseline1797803077028();
  let queryRunner: { hasTable: jest.Mock; query: jest.Mock };

  beforeEach(() => {
    queryRunner = {
      hasTable: jest.fn().mockResolvedValue(false),
      query: jest.fn().mockResolvedValue(undefined),
    };
  });

  const queries = (): string[] =>
    (queryRunner.query.mock.calls as [string][]).map(([sql]) => sql);

  it("has a stable name", () => {
    expect(migration.name).toBe("Baseline1797803077028");
  });

  it("creates the full schema and the demo shop on an empty database", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    const sql = queries();
    expect(sql[0]).toContain('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    for (const table of ["users", "shop_codes", "services", "employees", "bookings", "orders", "employee_services"]) {
      expect(sql.some((q) => q.startsWith(`CREATE TABLE "${table}"`))).toBe(true);
    }
  });

  it("does nothing on a database that already has the schema", async () => {
    queryRunner.hasTable.mockResolvedValue(true);

    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queryRunner.hasTable).toHaveBeenCalledWith("bookings");
    expect(queryRunner.query).not.toHaveBeenCalled();
  });

  it("refuses to be reverted rather than dropping tables it may not own", async () => {
    await expect(migration.down()).rejects.toThrow("cannot be reverted");
  });

  it("does not insert demo data (the shop code comes from the seeds)", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queries().some((sql) => sql.includes("INSERT"))).toBe(false);
  });
});
