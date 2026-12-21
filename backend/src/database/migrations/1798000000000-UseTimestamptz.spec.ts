import { QueryRunner } from "typeorm";
import { TIMESTAMP_COLUMNS, UseTimestamptz1798000000000 } from "./1798000000000-UseTimestamptz";

describe("UseTimestamptz1798000000000", () => {
  const migration = new UseTimestamptz1798000000000();
  let queryRunner: { query: jest.Mock };

  const queries = (): string[] =>
    (queryRunner.query.mock.calls as [string][]).map(([sql]) => sql);

  beforeEach(() => {
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("UseTimestamptz1798000000000");
  });

  it("converts every timestamp column to timestamptz, reading old values as UTC", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queries()).toHaveLength(TIMESTAMP_COLUMNS.length);
    expect(queries()[0]).toBe(
      `ALTER TABLE "bookings" ALTER COLUMN "startTime" TYPE TIMESTAMP WITH TIME ZONE USING "startTime" AT TIME ZONE 'UTC'`,
    );
    for (const sql of queries()) {
      expect(sql).toContain("WITH TIME ZONE");
    }
  });

  it("converts them back on revert", async () => {
    await migration.down(queryRunner as unknown as QueryRunner);

    expect(queries()).toHaveLength(TIMESTAMP_COLUMNS.length);
    for (const sql of queries()) {
      expect(sql).toContain("WITHOUT TIME ZONE");
    }
  });
});
