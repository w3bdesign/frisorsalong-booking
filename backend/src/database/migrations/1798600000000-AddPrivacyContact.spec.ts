import { QueryRunner } from "typeorm";
import { AddPrivacyContact1798600000000 } from "./1798600000000-AddPrivacyContact";

describe("AddPrivacyContact1798600000000", () => {
  const migration = new AddPrivacyContact1798600000000();
  const query = jest.fn().mockResolvedValue(undefined);
  const queryRunner = { query } as unknown as QueryRunner;

  beforeEach(() => query.mockClear());

  it("has a stable name", () => {
    expect(migration.name).toBe("AddPrivacyContact1798600000000");
  });

  it("adds an empty contact and drops it on revert", async () => {
    await migration.up(queryRunner);
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining(`ADD "privacy_contact" character varying(200) NOT NULL DEFAULT ''`));

    await migration.down(queryRunner);
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('DROP COLUMN "privacy_contact"'));
  });
});
