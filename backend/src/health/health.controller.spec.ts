import { HealthCheckService, TypeOrmHealthIndicator } from "@nestjs/terminus";
import { HealthController } from "./health.controller";

describe("HealthController", () => {
  it("checks that the database answers", async () => {
    const result = { status: "ok", info: {}, error: {}, details: {} };
    const health = {
      check: jest.fn(async (checks: (() => Promise<unknown>)[]) => {
        await Promise.all(checks.map((check) => check()));
        return result;
      }),
    };
    const db = { pingCheck: jest.fn().mockResolvedValue({ database: { status: "up" } }) };
    const controller = new HealthController(
      health as unknown as HealthCheckService,
      db as unknown as TypeOrmHealthIndicator,
    );

    await expect(controller.ready()).resolves.toBe(result);
    expect(db.pingCheck).toHaveBeenCalledWith("database", { timeout: 3000 });
  });
});
