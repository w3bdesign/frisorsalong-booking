import { getMetadataArgsStorage } from "typeorm";
import { User } from "../../users/entities/user.entity";
import { UserMfa } from "./user-mfa.entity";

describe("UserMfa", () => {
  it("belongs to one user and is deleted with them", () => {
    const relation = getMetadataArgsStorage().relations.find((item) => item.target === UserMfa);

    expect((relation?.type as () => unknown)()).toBe(User);
    expect(relation?.options.onDelete).toBe("CASCADE");
  });
});
