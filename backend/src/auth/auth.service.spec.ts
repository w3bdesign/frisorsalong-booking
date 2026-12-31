import { Test, TestingModule } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { AuthService } from "./auth.service";
import { UsersService } from "../users/users.service";
import { UserRole } from "../users/entities/user.entity";
import { BadRequestException, InternalServerErrorException } from "@nestjs/common";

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
  };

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
      expect(result.user).not.toHaveProperty("password");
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

      const result = await service.login(loginDto);

      expect(result).toHaveProperty("token");
      expect(result).toHaveProperty("user");
      expect(result.user).not.toHaveProperty("password");
    });

    it("should throw UnauthorizedException if user not found", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(null);

      await expect(service.login(loginDto)).rejects.toThrow(
        "Ugyldige innloggingsdetaljer"
      );
    });

    it("never returns the password hash or the token version", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce({ ...mockUser, addedLater: "secret" });

      const { user } = await service.login(loginDto);

      expect(new Set(Object.keys(user))).toEqual(
        new Set(["id", "email", "firstName", "lastName", "role", "phoneNumber", "createdAt", "updatedAt"]),
      );
      expect(mockJwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ ver: 2 }));
    });

    it("refuses a deactivated employee with the same message as a wrong password", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(mockUser);
      mockUsersService.isDeactivatedEmployee.mockResolvedValueOnce(true);

      await expect(service.login(loginDto)).rejects.toThrow("Ugyldige innloggingsdetaljer");
      expect(mockUsersService.isDeactivatedEmployee).toHaveBeenCalledWith("1");
      expect(mockJwtService.sign).not.toHaveBeenCalled();
    });

    it("should throw UnauthorizedException if password is invalid", async () => {
      mockUsersService.findByEmail.mockResolvedValueOnce(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(
        "Ugyldige innloggingsdetaljer"
      );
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
});
