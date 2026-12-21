import { QueryRunner } from "typeorm";
import { AddOpeningHours1798200000000 } from "./1798200000000-AddOpeningHours";
import { DEFAULT_OPENING_HOURS } from "../../shops/opening-hours";

describe("AddOpeningHours1798200000000", () => {
  const migration = new AddOpeningHours1798200000000();
  let queryRunner: { query: jest.Mock };

  const queries = (): string[] =>
    (queryRunner.query.mock.calls as [string][]).map(([sql]) => sql);

  beforeEach(() => {
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("AddOpeningHours1798200000000");
  });

  it("adds the settings columns, defaulting to the app's standard opening hours", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queries()).toEqual([
      expect.stringContaining(`ADD "opening_hours" jsonb NOT NULL DEFAULT '${JSON.stringify(DEFAULT_OPENING_HOURS)}'`),
      expect.stringContaining(`ADD "closed_dates" jsonb NOT NULL DEFAULT '[]'`),
      expect.stringContaining(`ADD "last_join_minutes_before_close" integer NOT NULL DEFAULT 30`),
    ]);
  });

  it("drops them again on revert", async () => {
    await migration.down(queryRunner as unknown as QueryRunner);

    expect(queries()).toEqual([
      expect.stringContaining('DROP COLUMN "last_join_minutes_before_close"'),
      expect.stringContaining('DROP COLUMN "closed_dates"'),
      expect.stringContaining('DROP COLUMN "opening_hours"'),
    ]);
  });
});
