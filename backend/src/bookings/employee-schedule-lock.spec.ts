import { EntityManager } from "typeorm";
import { lockEmployeeSchedule } from "./employee-schedule-lock";

describe("lockEmployeeSchedule", () => {
  it("takes a transaction-scoped advisory lock keyed by the employee", async () => {
    const query = jest.fn().mockResolvedValue([]);

    await lockEmployeeSchedule({ query } as unknown as EntityManager, "employee-1");

    expect(query).toHaveBeenCalledWith("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "employee-schedule:employee-1",
    ]);
  });
});
