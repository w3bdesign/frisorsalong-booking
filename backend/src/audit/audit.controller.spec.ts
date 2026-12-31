import { UserRole } from "../users/entities/user.entity";
import { AuditController } from "./audit.controller";
import { AuditQueryDto } from "./audit.dto";
import { AuditModule } from "./audit.module";
import { AuditService } from "./audit.service";

describe("AuditController", () => {
  const list = jest.fn().mockResolvedValue("page");
  const controller = new AuditController({ list } as unknown as AuditService);

  it("returns the first 50 events unless asked for another page", async () => {
    await expect(controller.list(new AuditQueryDto())).resolves.toBe("page");
    expect(list).toHaveBeenCalledWith({ page: 1, pageSize: 50 });
  });

  it("is for admins only", () => {
    const handler = Object.getOwnPropertyDescriptor(AuditController.prototype, "list")?.value as object;
    expect(Reflect.getMetadata("roles", handler)).toEqual([UserRole.ADMIN]);
  });

  it("belongs to a module that shares the service", () => {
    expect(Reflect.getMetadata("controllers", AuditModule)).toEqual([AuditController]);
    expect(Reflect.getMetadata("exports", AuditModule)).toEqual([AuditService]);
  });
});
