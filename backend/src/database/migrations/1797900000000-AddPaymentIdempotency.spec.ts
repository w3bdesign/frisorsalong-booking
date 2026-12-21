import { QueryRunner } from "typeorm";
import { AddPaymentIdempotency1797900000000 } from "./1797900000000-AddPaymentIdempotency";

describe("AddPaymentIdempotency1797900000000", () => {
  const migration = new AddPaymentIdempotency1797900000000();
  let queryRunner: { query: jest.Mock };

  const queries = (): string[] =>
    (queryRunner.query.mock.calls as [string][]).map(([sql]) => sql);

  beforeEach(() => {
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("AddPaymentIdempotency1797900000000");
  });

  it("adds the columns and a unique index on the idempotency key", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queries()).toEqual([
      expect.stringContaining('ADD "redirect_url" text'),
      expect.stringContaining('ADD "idempotency_key"'),
      expect.stringContaining('CREATE UNIQUE INDEX "UQ_payments_idempotency_key"'),
    ]);
  });

  it("drops them again on revert", async () => {
    await migration.down(queryRunner as unknown as QueryRunner);

    expect(queries()).toEqual([
      expect.stringContaining('DROP INDEX "public"."UQ_payments_idempotency_key"'),
      expect.stringContaining('DROP COLUMN "idempotency_key"'),
      expect.stringContaining('DROP COLUMN "redirect_url"'),
    ]);
  });
});
