import { QueryRunner } from "typeorm";
import { CreatePayments1797803258394 } from "./1797803258394-CreatePayments";

describe("CreatePayments1797803258394", () => {
  const migration = new CreatePayments1797803258394();
  let queryRunner: { query: jest.Mock };

  const queries = (): string[] =>
    (queryRunner.query.mock.calls as [string][]).map(([sql]) => sql);

  const withEnumType = (exists: boolean): void => {
    queryRunner.query.mockImplementation((sql: string) =>
      Promise.resolve(sql.includes("pg_type") ? [{ exists }] : undefined),
    );
  };

  beforeEach(() => {
    queryRunner = { query: jest.fn() };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("CreatePayments1797803258394");
  });

  it("creates the payments table and adds the status to an enum column", async () => {
    withEnumType(true);

    await migration.up(queryRunner as unknown as QueryRunner);

    const sql = queries();
    expect(sql.some((q) => q.startsWith('CREATE TABLE "payments"'))).toBe(true);
    expect(sql.at(-1)).toContain("ADD VALUE IF NOT EXISTS 'awaiting_payment'");
  });

  it("skips the enum change when booking status is a varchar", async () => {
    withEnumType(false);

    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queries().some((q) => q.includes("ADD VALUE"))).toBe(false);
  });

  it("cancels awaiting bookings and drops the table on revert", async () => {
    queryRunner.query.mockResolvedValue(undefined);

    await migration.down(queryRunner as unknown as QueryRunner);

    const sql = queries();
    expect(sql[0]).toContain(`SET "status" = 'cancelled' WHERE "status" = 'awaiting_payment'`);
    expect(sql).toContain('DROP TABLE "payments"');
  });
});
