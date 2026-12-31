import { QueryRunner } from "typeorm";
import { AddTokenVersion1798300000000 } from "./1798300000000-AddTokenVersion";

describe("AddTokenVersion1798300000000", () => {
  const migration = new AddTokenVersion1798300000000();
  let queryRunner: { query: jest.Mock };

  beforeEach(() => {
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("AddTokenVersion1798300000000");
  });

  it("starts every user at version 0", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queryRunner.query.mock.calls).toEqual([
      [expect.stringContaining('ADD "token_version" integer NOT NULL DEFAULT 0')],
    ]);
  });

  it("drops the column on revert", async () => {
    await migration.down(queryRunner as unknown as QueryRunner);

    expect(queryRunner.query.mock.calls).toEqual([
      [expect.stringContaining('DROP COLUMN "token_version"')],
    ]);
  });
});
