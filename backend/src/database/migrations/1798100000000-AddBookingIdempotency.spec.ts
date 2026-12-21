import { QueryRunner } from "typeorm";
import { AddBookingIdempotency1798100000000 } from "./1798100000000-AddBookingIdempotency";

describe("AddBookingIdempotency1798100000000", () => {
  const migration = new AddBookingIdempotency1798100000000();
  let queryRunner: { query: jest.Mock };

  const queries = (): string[] =>
    (queryRunner.query.mock.calls as [string][]).map(([sql]) => sql);

  beforeEach(() => {
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("AddBookingIdempotency1798100000000");
  });

  it("adds the column and a unique index", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queries()).toEqual([
      expect.stringContaining('ADD "idempotency_key"'),
      expect.stringContaining('CREATE UNIQUE INDEX "UQ_bookings_idempotency_key"'),
    ]);
  });

  it("drops them again on revert", async () => {
    await migration.down(queryRunner as unknown as QueryRunner);

    expect(queries()).toEqual([
      expect.stringContaining('DROP INDEX "public"."UQ_bookings_idempotency_key"'),
      expect.stringContaining('DROP COLUMN "idempotency_key"'),
    ]);
  });
});
