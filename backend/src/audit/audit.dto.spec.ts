import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AuditQueryDto } from "./audit.dto";

describe("AuditQueryDto", () => {
  const failed = async (query: object): Promise<string[]> =>
    (await validate(plainToInstance(AuditQueryDto, query))).map(({ property }) => property);

  it("reads the numbers from the query string", async () => {
    const query = { page: "2", pageSize: "100" };
    expect(plainToInstance(AuditQueryDto, query)).toEqual({ page: 2, pageSize: 100 });
    await expect(failed(query)).resolves.toEqual([]);
    await expect(failed({})).resolves.toEqual([]);
  });

  it("refuses pages that do not exist and sizes over 100", async () => {
    await expect(failed({ page: "0", pageSize: "101" })).resolves.toEqual(["page", "pageSize"]);
    await expect(failed({ page: "to" })).resolves.toEqual(["page"]);
  });
});
