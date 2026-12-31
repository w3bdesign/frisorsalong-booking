import { Test, TestingModule } from "@nestjs/testing";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { User, UserRole } from "../users/entities/user.entity";
import { LoginDto } from "./dto/login.dto";

describe("AuthController", () => {
  let controller: AuthController;

  const mockUser: User = {
    id: "1",
    email: "test@example.com",
    firstName: "Test",
    lastName: "User",
    role: UserRole.CUSTOMER,
    password: "hashed_password",
    phoneNumber: "1234567890",
    tokenVersion: 0,
    mustChangePassword: false,
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-01"),
    hashPassword: jest.fn(),
    validatePassword: jest.fn(),
  };

  const mockAuthResponse = {
    user: mockUser,
    token: "jwt_token",
  };

  const mockAuthService = {
    login: jest.fn().mockImplementation(() => Promise.resolve(mockAuthResponse)),
    changePassword: jest.fn().mockResolvedValue({ token: "new_token" }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);

    // Clear mock calls between tests
    jest.clearAllMocks();
  });

  it("should be defined", () => {
    expect(controller).toBeDefined();
  });

  describe("login", () => {
    const loginDto: LoginDto = {
      email: "test@example.com",
      password: "password123",
    };

    it("should successfully login a user", async () => {
      const result = await controller.login(loginDto, "192.0.2.1");

      expect(result).toEqual(mockAuthResponse);
      expect(mockAuthService.login).toHaveBeenCalledWith(loginDto, "192.0.2.1");
    });

    it("should pass through service errors", async () => {
      const error = new Error("Login failed");
      mockAuthService.login.mockRejectedValueOnce(error);

      await expect(controller.login(loginDto, "192.0.2.1")).rejects.toThrow(error);
    });
  });

  describe("getProfile", () => {
    it("returns the user that JwtStrategy attached to the request", () => {
      const profile = { ...mockUser, mfaEnabled: true, setupRequired: null };

      expect(controller.getProfile(profile)).toBe(profile);
    });
  });

  describe("changePassword", () => {
    it("changes the signed-in user's own password", async () => {
      const dto = { currentPassword: "gammeltpassord", newPassword: "nyttpassord1" };

      await expect(controller.changePassword(mockUser, dto)).resolves.toEqual({ token: "new_token" });

      expect(mockAuthService.changePassword).toHaveBeenCalledWith("1", dto);
    });
  });
});
