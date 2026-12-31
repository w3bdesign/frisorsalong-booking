import { QueryRunner } from "typeorm";
import { AddStaffMfa1798400000000 } from "./1798400000000-AddStaffMfa";

describe("AddStaffMfa1798400000000", () => {
  const migration = new AddStaffMfa1798400000000();
  let queryRunner: { query: jest.Mock };

  beforeEach(() => {
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it("has a stable name", () => {
    expect(migration.name).toBe("AddStaffMfa1798400000000");
  });

  it("adds the MFA table and leaves existing passwords valid", async () => {
    await migration.up(queryRunner as unknown as QueryRunner);

    expect(queryRunner.query.mock.calls).toEqual([
      [expect.stringContaining('ADD "must_change_password" boolean NOT NULL DEFAULT false')],
      [expect.stringMatching(/CREATE TABLE "user_mfa".*ON DELETE CASCADE/)],
    ]);
  });

  it("removes both on revert", async () => {
    await migration.down(queryRunner as unknown as QueryRunner);

    expect(queryRunner.query.mock.calls).toEqual([
      ['DROP TABLE "user_mfa"'],
      [expect.stringContaining('DROP COLUMN "must_change_password"')],
    ]);
  });
});
