import { DynamicModule } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ShopsModule } from "./shops.module";
import { ShopsService } from "./shops.service";
import { ShopsController } from "./shops.controller";
import { AuthModule } from "../auth/auth.module";

describe("ShopsModule", () => {
  const imports = Reflect.getMetadata("imports", ShopsModule) as (DynamicModule | (new () => unknown))[];

  it("imports the shop repository and auth (for the admin settings routes)", () => {
    expect(imports).toContain(AuthModule);
    expect(imports.some((imp) => typeof imp === "object" && imp.module === TypeOrmModule)).toBe(true);
  });

  it("registers the controller and exports the service", () => {
    expect(Reflect.getMetadata("controllers", ShopsModule)).toEqual([ShopsController]);
    expect(Reflect.getMetadata("providers", ShopsModule)).toEqual([ShopsService]);
    expect(Reflect.getMetadata("exports", ShopsModule)).toEqual([ShopsService]);
  });
});
