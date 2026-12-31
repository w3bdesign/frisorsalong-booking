import { AuthService } from "../auth.service";
import { User } from "../../users/entities/user.entity";
import { MfaController } from "./mfa.controller";

describe("MfaController", () => {
  const auth = {
    verifyMfa: jest.fn().mockResolvedValue("session"),
    beginMfa: jest.fn().mockResolvedValue("setup"),
    confirmMfa: jest.fn().mockResolvedValue("codes"),
    disableMfa: jest.fn().mockResolvedValue(undefined),
  };
  const controller = new MfaController(auth as unknown as AuthService);
  const user = { id: "1" } as User;

  it("passes the second login step on", async () => {
    const dto = { challengeToken: "c", code: "123456" };
    await expect(controller.verify(dto, "192.0.2.1")).resolves.toBe("session");
    expect(auth.verifyMfa).toHaveBeenCalledWith(dto, "192.0.2.1");
  });

  it("sets MFA up and turns it off for the signed-in user only", async () => {
    await expect(controller.setup(user, { currentPassword: "pw" })).resolves.toBe("setup");
    expect(auth.beginMfa).toHaveBeenCalledWith("1", "pw");
    await expect(controller.confirm(user, { code: "123456" })).resolves.toBe("codes");
    expect(auth.confirmMfa).toHaveBeenCalledWith("1", "123456");
    await controller.disable(user, { currentPassword: "pw" });
    expect(auth.disableMfa).toHaveBeenCalledWith("1", "pw");
  });
});
