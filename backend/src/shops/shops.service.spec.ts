import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";
import { DAILY_LIMIT_MESSAGE, ShopsService } from "./shops.service";
import { ShopCode } from "./entities/shop-code.entity";
import { HttpException, HttpStatus, UnauthorizedException } from "@nestjs/common";
import { startOfOsloDay } from "../config/time";

describe("ShopsService", () => {
  let service: ShopsService;

  const mockRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ShopsService,
        {
          provide: getRepositoryToken(ShopCode),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<ShopsService>(ShopsService);
    module.get<Repository<ShopCode>>(getRepositoryToken(ShopCode));
    jest.clearAllMocks();
  });

  describe("validateShopCode", () => {
    it("returns an active shop code without counting anything", async () => {
      const mockShopCode = { id: "shop-1", code: "TEST123", isActive: true };
      mockRepository.findOne.mockResolvedValue(mockShopCode);

      await expect(service.validateShopCode("TEST123")).resolves.toBe(mockShopCode);
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { code: "TEST123", isActive: true },
      });
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it("should throw UnauthorizedException for invalid shop code", async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.validateShopCode("INVALID")).rejects.toThrow(
        new UnauthorizedException("Ugyldig salongkode"),
      );
    });
  });

  describe("consumeDailySlot", () => {
    const managerWith = (affected: number | undefined) => {
      const builder = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setParameter: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected }),
      };
      const manager = { createQueryBuilder: jest.fn().mockReturnValue(builder) };
      return { builder, manager: manager as unknown as EntityManager };
    };

    it("takes a slot with one conditional UPDATE that restarts at Oslo midnight", async () => {
      const { builder, manager } = managerWith(1);

      await service.consumeDailySlot("shop-1", manager);

      expect(builder.update).toHaveBeenCalledWith(ShopCode);
      expect(builder.where).toHaveBeenCalledWith("id = :shopId", { shopId: "shop-1" });
      expect(builder.andWhere).toHaveBeenCalledWith(expect.stringContaining("< daily_booking_limit"));
      expect(builder.setParameter).toHaveBeenCalledWith("startOfDay", startOfOsloDay());
      const [values] = builder.set.mock.calls[0] as [{ todayBookingCount: () => string; lastBookingTime: () => string }];
      expect(values.todayBookingCount()).toContain("today_booking_count + 1");
      expect(values.lastBookingTime()).toBe("now()");
    });

    it.each([0, undefined])("answers 429 when no slot is left (affected: %s)", async (affected) => {
      const { manager } = managerWith(affected);

      const promise = service.consumeDailySlot("shop-1", manager);
      await expect(promise).rejects.toBeInstanceOf(HttpException);
      await expect(promise).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS, message: DAILY_LIMIT_MESSAGE });
    });
  });

  describe("createShopCode", () => {
    it("should create a shop code with provided code", async () => {
      const mockShopCode: Partial<ShopCode> = {
        code: "TEST123",
        shopName: "Test Shop",
      };

      mockRepository.create.mockReturnValue(mockShopCode);
      mockRepository.save.mockResolvedValue(mockShopCode);

      const result = await service.createShopCode("Test Shop", "TEST123");

      expect(result).toEqual(mockShopCode);
      expect(mockRepository.create).toHaveBeenCalledWith(mockShopCode);
      expect(mockRepository.save).toHaveBeenCalledWith(mockShopCode);
    });

    it("should create a shop code with auto-generated code", async () => {
      mockRepository.create.mockImplementation((data: Partial<ShopCode>): ShopCode => ({
        ...data,
        id: "test-id",
        code: "ABC123", // Changed to 6 characters
        isActive: true,
        todayBookingCount: 0,
        dailyBookingLimit: 100,
        lastBookingTime: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        shopName: data.shopName ?? "Test Shop"
      }));
      
      mockRepository.save.mockImplementation((data: ShopCode): Promise<ShopCode> => Promise.resolve(data));

      const result = await service.createShopCode("Test Shop");

      expect(result).toBeDefined();
      expect(result.shopName).toBe("Test Shop");
      expect(result.code).toBeDefined();
      // 8 random bytes from crypto, as hex
      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ code: expect.stringMatching(/^[0-9A-F]{16}$/) as unknown }),
      );
      expect(mockRepository.save).toHaveBeenCalled();
    });
  });

  describe("deactivateShopCode", () => {
    it("should deactivate a shop code", async () => {
      mockRepository.update.mockResolvedValue({ affected: 1 });

      await service.deactivateShopCode("TEST123");

      expect(mockRepository.update).toHaveBeenCalledWith(
        { code: "TEST123" },
        { isActive: false }
      );
    });
  });

  describe("updateDailyLimit", () => {
    it("should update daily booking limit", async () => {
      mockRepository.update.mockResolvedValue({ affected: 1 });

      await service.updateDailyLimit("TEST123", 200);

      expect(mockRepository.update).toHaveBeenCalledWith(
        { code: "TEST123" },
        { dailyBookingLimit: 200 }
      );
    });
  });
});
