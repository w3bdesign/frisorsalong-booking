import { UserRole } from "../users/entities/user.entity";
import { pendingSetup } from "./pending-setup";

describe("pendingSetup", () => {
  it.each([
    [UserRole.ADMIN, true, false, "password"],
    [UserRole.ADMIN, false, false, "mfa"],
    [UserRole.ADMIN, false, true, null],
    [UserRole.EMPLOYEE, true, true, "password"],
    [UserRole.EMPLOYEE, false, false, null],
    [UserRole.CUSTOMER, false, false, null],
  ])("%s, temporary password %s, MFA %s: %s", (role, mustChangePassword, mfaEnabled, expected) => {
    expect(pendingSetup({ role, mustChangePassword }, mfaEnabled)).toBe(expected);
  });
});
