import { QueryRunner } from "typeorm";
import { AUDIT_RETENTION_DAYS } from "../../audit/audit-retention.service";
import { AddAuditEvents1798500000000 } from "./1798500000000-AddAuditEvents";

describe("AddAuditEvents1798500000000", () => {
  const migration = new AddAuditEvents1798500000000();
  let queryRunner: { query: jest.Mock };

  beforeEach(() => {
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("AddAuditEvents1798500000000");
  });

  it("creates the table and protects its rows for as long as the nightly job keeps them", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queryRunner.query.mock.calls).toEqual([
      [expect.stringContaining('CREATE TABLE "audit_events"')],
      [expect.stringContaining("CREATE INDEX")],
      [expect.stringContaining(`interval '${String(AUDIT_RETENTION_DAYS)} days'`)],
      [expect.stringContaining("BEFORE UPDATE OR DELETE")],
      [expect.stringContaining("BEFORE TRUNCATE")],
    ]);
  });

  it("removes both on revert", async () => {
    await migration.down(queryRunner as unknown as QueryRunner);

    expect(queryRunner.query.mock.calls).toEqual([
      ['DROP TABLE "audit_events"'],
      ['DROP FUNCTION "protect_audit_events"()'],
    ]);
  });
});
