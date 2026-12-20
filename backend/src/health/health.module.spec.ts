import { MODULE_METADATA } from "@nestjs/common/constants";
import { HealthController } from "./health.controller";
import { HealthModule } from "./health.module";

describe("HealthModule", () => {
  it("registers the health controller", () => {
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, HealthModule)).toEqual([
      HealthController,
    ]);
  });
});
