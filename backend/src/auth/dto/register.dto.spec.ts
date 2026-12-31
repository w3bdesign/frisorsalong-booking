import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { RegisterDto } from "./register.dto";
import { UserRole } from "../../users/entities/user.entity";

const validInput = {
  email: "user@example.com",
  password: "et-langt-passord",
  firstName: "John",
  lastName: "Doe",
};

describe("RegisterDto", () => {
  it("accepts a valid registration", async () => {
    expect(await validate(plainToInstance(RegisterDto, validInput))).toHaveLength(0);
  });

  it("has no role field, so the API rejects one with forbidNonWhitelisted", async () => {
    const dto = plainToInstance(RegisterDto, { ...validInput, role: UserRole.ADMIN });

    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });

    expect(errors.map((error) => error.property)).toEqual(["role"]);
  });

  it("rejects an invalid email with a Norwegian message", async () => {
    const dto = plainToInstance(RegisterDto, { ...validInput, email: "not-an-email" });

    const errors = await validate(dto);

    expect(errors).toHaveLength(1);
    expect(errors[0].constraints?.isEmail).toBe("Vennligst oppgi en gyldig e-postadresse");
  });

  it.each([
    ["x".repeat(14), "minLength"],
    ["x".repeat(73), "maxLength"],
  ])("rejects a password outside 15-72 characters", async (password, rule) => {
    const errors = await validate(plainToInstance(RegisterDto, { ...validInput, password }));

    expect(errors).toHaveLength(1);
    expect(Object.keys(errors[0].constraints ?? {})).toEqual([rule]);
  });
});
