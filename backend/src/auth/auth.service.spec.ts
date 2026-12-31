import { Test, TestingModule } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { AuthService } from "./auth.service";
import { AuthResponse } from "./interfaces/auth.interface";
import { MfaService } from "./mfa/mfa.service";
import { AuditService } from "../audit/audit.service";
import { UsersService } from "../users/users.service";
import { UserRole } from "../users/entities/user.entity";
import { BadRequestException, InternalServerErrorException, UnauthorizedException } from "@nestjs/common";

import * as bcrypt from "bcrypt";

jest.mock("bcrypt", () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

describe("AuthService", () => {
  let service: AuthService;

  const mockUser = {
    id: "1",
    email: "test@example.com",
    firstName: "Test",
    lastName: "User",
    password: "hashedPassword",
    role: UserRole.CUSTOMER,
    tokenVersion: 2,
    mustChangePassword: false,
  };

  const mockUsersService = {
    findByEmail: jest.fn().mockImplementation(() => Promise.resolve(null)),
    create: jest.fn().mockImplementation(() => Promise.resolve(mockUser)),
    findOne: jest.fn(),
    setPassword: jest.fn(),
    isDeactivatedEmployee: jest.fn().mockResolvedValue(false),
  };

  const mockJwtService = {
    sign: jest.fn().mockReturnValue("jwt_token"),
    verify: jest.fn(),
  };

  const mockMfaService = {
    isEnabled: jest.fn().mockResolvedValue(false),
    begin: jest.fn(),
    confirm: jest.fn(),
    check: jest.fn(),
    disable: jest.fn(),
  };

  const mockAudit = { record: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        { provide: MfaService, useValue: mockMfaService },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);

    // Clear mock calls between tests
    jest.clearAllMocks();
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  describe("register", () => {
    const registerDto = {
      email: "test@example.com",
      password: "password123",
      firstName: "Test",
      lastName: "User",
    };

    it("always registers a customer, even if a role is smuggled in", async () => {
      await service.register({ ...registerDto, role: UserRole.ADMIN } as typeof registerDto);

      expect(mockUsersService.create).toHaveBeenCalledWith(
        expect.objectContaining({ role: UserRole.CUSTOMER }),
      );
    });

    it("should successfully register a new user", async () => {
      const result = await service.register(registerDto);

      expect(result).toHaveProperty("token");
      expect(result).toHaveProperty("user");
      expect(JSON.stringify(result)).not.toContain("hashedPassword");
      expect(mockUsersService.create).toHaveBeenCalled();
    });

    it("should throw ConflictException if email already exists", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(mockUser);

      await expect(service.register(registerDto)).rejects.toThrow(
        "E-postadressen er allerede i bruk"
      );
    });

    it("hides unexpected error details behind a Norwegian message", async () => {
      mockUsersService.create.mockRejectedValueOnce(new Error("db down"));

      const promise = service.register(registerDto);

      await expect(promise).rejects.toBeInstanceOf(InternalServerErrorException);
      await expect(promise).rejects.toThrow("Feil under registrering");
    });

    it("should use a Norwegian fallback message for non-Error failures", async () => {
      mockUsersService.create.mockRejectedValueOnce("boom");

      const promise = service.register(registerDto);

      await expect(promise).rejects.toBeInstanceOf(InternalServerErrorException);
      await expect(promise).rejects.toThrow("Feil under registrering");
    });
  });

  describe("login", () => {
    const loginDto = {
      email: "test@example.com",
      password: "password123",
    };

    beforeEach(() => {
      // Setup bcrypt mock before each test
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    });

    it("should successfully login a user", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(mockUser);

      const result = await service.login(loginDto, "192.0.2.1");

      expect(mockAudit.record).toHaveBeenCalledWith({
        action: "login",
        outcome: "success",
        target: { type: "user", id: "1" },
        ip: "192.0.2.1",
      });
      expect(result).toHaveProperty("token");
      expect(result).toHaveProperty("user");
      expect(JSON.stringify(result)).not.toContain("hashedPassword");
    });

    it("should throw UnauthorizedException if user not found", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(null);

      await expect(service.login(loginDto, "192.0.2.1")).rejects.toThrow(
        "Ugyldige innloggingsdetaljer"
      );
      // Never the address that was tried.
      expect(mockAudit.record.mock.calls).toEqual([[{ action: "login", outcome: "failure", ip: "192.0.2.1" }]]);
    });

    it("never returns the password hash or the token version", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce({ ...mockUser, addedLater: "secret" });

      const { user } = (await service.login(loginDto)) as AuthResponse;

      expect(new Set(Object.keys(user))).toEqual(
        new Set(["id", "email", "firstName", "lastName", "role", "phoneNumber", "createdAt", "updatedAt", "mfaEnabled", "setupRequired"]),
      );
      expect(mockJwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ ver: 2 }));
    });

    it("asks for a code instead of signing in when MFA is on", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(mockUser);
      mockMfaService.isEnabled.mockResolvedValueOnce(true);

      await expect(service.login(loginDto)).resolves.toEqual({
        mfaRequired: true,
        challengeToken: "jwt_token",
      });
      expect(mockJwtService.sign).toHaveBeenCalledTimes(1);
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: "1", ver: 2, purpose: "mfa" },
        { expiresIn: "5m" },
      );
      expect(mockAudit.record.mock.calls).toEqual([
        [expect.objectContaining({ action: "login.challenge", outcome: "success" })],
      ]);
    });

    it("refuses a deactivated employee with the same message as a wrong password", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(mockUser);
      mockUsersService.isDeactivatedEmployee.mockResolvedValueOnce(true);

      await expect(service.login(loginDto)).rejects.toThrow("Ugyldige innloggingsdetaljer");
      expect(mockUsersService.isDeactivatedEmployee).toHaveBeenCalledWith("1");
      expect(mockAudit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "login", outcome: "failure" }));
      expect(mockJwtService.sign).not.toHaveBeenCalled();
    });

    it("should throw UnauthorizedException if password is invalid", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(
        "Ugyldige innloggingsdetaljer"
      );
      expect(mockAudit.record.mock.calls).toEqual([
        [{ action: "login", outcome: "failure", target: { type: "user", id: "1" }, ip: undefined }],
      ]);
    });

    it("hides unexpected error details behind a Norwegian message", async () => {
      mockUsersService.findByEmail.mockRejectedValueOnce(new Error("db down"));

      const promise = service.login(loginDto);

      await expect(promise).rejects.toBeInstanceOf(InternalServerErrorException);
      await expect(promise).rejects.toThrow("Feil under innlogging");
    });

    it("should use a Norwegian fallback message for non-Error failures", async () => {
      mockUsersService.findByEmail.mockRejectedValueOnce("boom");

      const promise = service.login(loginDto);

      await expect(promise).rejects.toBeInstanceOf(InternalServerErrorException);
      await expect(promise).rejects.toThrow("Feil under innlogging");
    });
  });

  describe("changePassword", () => {
    const dto = { currentPassword: "gammeltpassord", newPassword: "nyttpassord1" };

    beforeEach(() => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
    });

    it("stores a hash of the new password and returns a new token", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue("newHash");

      mockUsersService.setPassword.mockResolvedValue({ ...mockUser, tokenVersion: 3 });

      await expect(service.changePassword("1", dto)).resolves.toEqual({ token: "jwt_token" });

      expect(bcrypt.compare).toHaveBeenCalledWith("gammeltpassord", "hashedPassword");
      expect(bcrypt.hash).toHaveBeenCalledWith("nyttpassord1", 10);
      expect(mockUsersService.setPassword).toHaveBeenCalledWith("1", "newHash");
      // The new token belongs to the new version, so it outlives the change.
      expect(mockJwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ sub: "1", ver: 3 }));
    });

    it("refuses a wrong current password with 400, not 401", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.changePassword("1", dto)).rejects.toThrow(
        new BadRequestException("Det nåværende passordet er feil"),
      );
      expect(mockAudit.record).toHaveBeenCalledWith({
        action: "password.change",
        outcome: "failure",
        actorId: "1",
        target: { type: "user", id: "1" },
      });
      expect(mockUsersService.setPassword).not.toHaveBeenCalled();
    });

    it("refuses to keep the same password", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(
        service.changePassword("1", { currentPassword: "nyttpassord1", newPassword: "nyttpassord1" }),
      ).rejects.toThrow("Det nye passordet må være forskjellig fra det gamle");
      expect(mockUsersService.setPassword).not.toHaveBeenCalled();
    });
  });

  describe("verifyMfa", () => {
    const dto = { challengeToken: "challenge", code: "123456" };
    const expired = new UnauthorizedException("Innloggingen er utløpt. Logg inn på nytt.");

    beforeEach(() => {
      mockJwtService.verify.mockReturnValue({ sub: "1", ver: 2, purpose: "mfa" });
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockMfaService.check.mockResolvedValue("ok");
    });

    it("signs the user in when the code is right", async () => {
      await expect(service.verifyMfa(dto, "192.0.2.1")).resolves.toMatchObject({
        token: "jwt_token",
        user: { id: "1", mfaEnabled: true },
      });
      expect(mockAudit.record).toHaveBeenCalledWith({
        action: "login.code",
        outcome: "success",
        target: { type: "user", id: "1" },
        ip: "192.0.2.1",
      });
      expect(mockJwtService.verify).toHaveBeenCalledWith("challenge");
      expect(mockMfaService.check).toHaveBeenCalledWith("1", "123456");
    });

    it("refuses an expired or forged challenge", async () => {
      mockJwtService.verify.mockImplementation(() => {
        throw new Error("jwt expired");
      });
      await expect(service.verifyMfa(dto)).rejects.toThrow(expired);
    });

    it("refuses a session token used as a challenge", async () => {
      mockJwtService.verify.mockReturnValue({ sub: "1", ver: 2, email: "test@example.com" });
      await expect(service.verifyMfa(dto)).rejects.toThrow(expired);
      expect(mockMfaService.check).not.toHaveBeenCalled();
    });

    it("refuses a challenge from before a password change", async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, tokenVersion: 3 });
      await expect(service.verifyMfa(dto)).rejects.toThrow(expired);
    });

    it("refuses an employee deactivated since the first step", async () => {
      mockUsersService.isDeactivatedEmployee.mockResolvedValueOnce(true);
      await expect(service.verifyMfa(dto)).rejects.toThrow(expired);
      expect(mockMfaService.check).not.toHaveBeenCalled();
    });

    it.each([
      ["invalid", 400, "Koden er feil eller allerede brukt"],
      ["locked", 429, "For mange feil koder. Prøv igjen om 15 minutter."],
    ])("answers an %s code with %i", async (result, status, message) => {
      mockMfaService.check.mockResolvedValue(result);
      await expect(service.verifyMfa(dto)).rejects.toMatchObject({ status, message });
      expect(mockAudit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "login.code", outcome: "failure" }));
      expect(mockJwtService.sign).not.toHaveBeenCalled();
    });
  });

  describe("MFA setup", () => {
    beforeEach(() => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    });

    it("starts after checking the password", async () => {
      const setup = { secret: "ABC", otpauthUrl: "otpauth://totp/x" };
      mockMfaService.begin.mockResolvedValue(setup);

      await expect(service.beginMfa("1", "pw")).resolves.toEqual(setup);
      expect(bcrypt.compare).toHaveBeenCalledWith("pw", "hashedPassword");
      expect(mockMfaService.begin).toHaveBeenCalledWith(mockUser);
    });

    it("returns the recovery codes and a token of the new version", async () => {
      mockMfaService.confirm.mockResolvedValue(["AAAA-BBBB"]);
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, tokenVersion: 3 });

      await expect(service.confirmMfa("1", "123456")).resolves.toEqual({
        recoveryCodes: ["AAAA-BBBB"],
        token: "jwt_token",
      });
      expect(mockJwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ ver: 3 }));
    });

    it("turns off after checking the password", async () => {
      await service.disableMfa("1", "pw");
      expect(mockMfaService.disable).toHaveBeenCalledWith("1");
    });

    it("needs the right password to start or turn off", async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.beginMfa("1", "feil")).rejects.toThrow("Det nåværende passordet er feil");
      await expect(service.disableMfa("1", "feil")).rejects.toThrow("Det nåværende passordet er feil");
      expect(mockMfaService.begin).not.toHaveBeenCalled();
      expect(mockMfaService.disable).not.toHaveBeenCalled();
      expect(mockAudit.record.mock.calls).toEqual([
        [expect.objectContaining({ action: "mfa.enable", outcome: "failure" })],
        [expect.objectContaining({ action: "mfa.disable", outcome: "failure" })],
      ]);
    });
  });
});
