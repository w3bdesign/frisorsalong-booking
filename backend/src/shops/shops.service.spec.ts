import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";
import {
  DAILY_LIMIT_MESSAGE,
  QUEUE_CLOSED_TODAY_MESSAGE,
  SALON_CLOSED_MESSAGE,
  ShopsService,
} from "./shops.service";
import { AuditService } from "../audit/audit.service";
import { ShopCode } from "./entities/shop-code.entity";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { startOfOsloDay } from "../config/time";
import { DEFAULT_OPENING_HOURS } from "./opening-hours";
import { UpdateShopSettingsDto } from "./dto/shop-settings.dto";

describe("ShopsService", () => {
  let service: ShopsService;

  const mockRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  };
  const manager = { getRepository: () => mockRepository };
  Object.assign(mockRepository, {
    manager: { transaction: (work: (value: typeof manager) => unknown) => work(manager) },
  });
  const mockAudit = { record: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ShopsService,
        {
          provide: getRepositoryToken(ShopCode),
          useValue: mockRepository,
        },
        { provide: AuditService, useValue: mockAudit },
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
        openingHours: DEFAULT_OPENING_HOURS,
        closedDates: [],
        lastJoinMinutesBeforeClose: 30,
        createdAt: new Date(),
        updatedAt: new Date(),
        shopName: data.shopName ?? "Test Shop",
        privacyContact: "",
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

  // Oslo is UTC+1 in February: 2026-02-09 is a Monday.
  const shop = {
    id: "shop-1",
    shopName: "Frisørsalong",
    dailyBookingLimit: 100,
    lastJoinMinutesBeforeClose: 30,
    openingHours: DEFAULT_OPENING_HOURS,
    closedDates: [] as string[],
    privacyContact: "Spør Kari",
  } as ShopCode;

  describe("statusOf", () => {
    it("adds the name and hours to the opening status", () => {
      expect(service.statusOf(shop, new Date("2026-02-09T09:00:00Z"))).toEqual({
        shopName: "Frisørsalong",
        privacyContact: "Spør Kari",
        openingHours: DEFAULT_OPENING_HOURS,
        isOpen: true,
        acceptsWalkIns: true,
        closesAt: "17:00",
        joinUntil: "16:30",
        nextOpening: null,
      });
    });

    it("defaults to now", () => {
      expect(service.statusOf(shop)).toMatchObject({ shopName: "Frisørsalong", privacyContact: "Spør Kari" });
    });
  });

  describe("assertAcceptsWalkIns", () => {
    it("lets walk-ins in during opening hours", () => {
      expect(() => { service.assertAcceptsWalkIns(shop, new Date("2026-02-09T09:00:00Z")); }).not.toThrow();
    });

    it("refuses them when the salon is closed", () => {
      expect(() => { service.assertAcceptsWalkIns(shop, new Date("2026-02-09T20:00:00Z")); }).toThrow(
        new ConflictException(SALON_CLOSED_MESSAGE),
      );
    });

    it("refuses them just before closing time", () => {
      expect(() => { service.assertAcceptsWalkIns(shop, new Date("2026-02-09T15:45:00Z")); }).toThrow(
        new ConflictException(QUEUE_CLOSED_TODAY_MESSAGE),
      );
    });

    it("defaults to now", () => {
      jest.useFakeTimers().setSystemTime(new Date("2026-02-09T20:00:00Z"));
      try {
        expect(() => {
          service.assertAcceptsWalkIns(shop);
        }).toThrow(SALON_CLOSED_MESSAGE);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("settings", () => {
    const dto = (overrides: Partial<UpdateShopSettingsDto> = {}): UpdateShopSettingsDto => ({
      shopName: "Ny salong",
      dailyBookingLimit: 50,
      lastJoinMinutesBeforeClose: 15,
      openingHours: { monday: { open: "08:00", close: "16:00" }, tuesday: null },
      closedDates: ["2026-12-25", "2026-12-24", "2026-12-25"],
      privacyContact: " post@salong.no ",
      ...overrides,
    });

    it("reads the oldest active shop's settings", async () => {
      mockRepository.findOne.mockResolvedValueOnce(shop);

      await expect(service.getSettings()).resolves.toEqual({
        shopName: "Frisørsalong",
        dailyBookingLimit: 100,
        lastJoinMinutesBeforeClose: 30,
        openingHours: DEFAULT_OPENING_HOURS,
        closedDates: [],
        privacyContact: "Spør Kari",
      });
      expect(mockRepository.findOne).toHaveBeenCalledWith({ where: { isActive: true }, order: { createdAt: "ASC" } });
    });

    it("answers 404 when there is no active shop", async () => {
      mockRepository.findOne.mockResolvedValueOnce(null);
      await expect(service.getSettings()).rejects.toThrow(new NotFoundException("Fant ingen aktiv salong"));
    });

    it("saves every day (missing days closed) and sorted, unique closed dates", async () => {
      mockRepository.findOne.mockResolvedValueOnce({ ...shop });
      mockRepository.save.mockImplementationOnce((saved: ShopCode) => Promise.resolve(saved));

      const result = await service.updateSettings(dto(), "admin-1");

      expect(mockAudit.record).toHaveBeenCalledWith(
        { action: "shop_settings.update", actorId: "admin-1", target: { type: "shop", id: shop.id } },
        manager,
      );

      expect(result).toEqual({
        shopName: "Ny salong",
        dailyBookingLimit: 50,
        lastJoinMinutesBeforeClose: 15,
        openingHours: {
          monday: { open: "08:00", close: "16:00" },
          tuesday: null,
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
        },
        closedDates: ["2026-12-24", "2026-12-25"],
        privacyContact: "post@salong.no",
      });
    });

    it("refuses a day that closes before it opens, naming the day", async () => {
      await expect(
        service.updateSettings(dto({ openingHours: { friday: { open: "17:00", close: "09:00" } } }), "admin-1"),
      ).rejects.toThrow(new BadRequestException("Fredag: Åpningstiden må være før stengetiden"));
      expect(mockRepository.save).not.toHaveBeenCalled();
    });
  });
});
