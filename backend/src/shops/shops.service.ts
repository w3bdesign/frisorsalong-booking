import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";
import { randomBytes } from "node:crypto";
import { ShopCode } from "./entities/shop-code.entity";
import { AuditService } from "../audit/audit.service";
import { DAY_NAMES, startOfOsloDay } from "../config/time";
import { DAY_LABELS, OpeningHours, invalidDay, openingStatus } from "./opening-hours";
import { ShopSettingsDto, ShopStatusDto, UpdateShopSettingsDto } from "./dto/shop-settings.dto";

export const DAILY_LIMIT_MESSAGE = "Dagens grense for bestillinger er nådd";
export const SALON_CLOSED_MESSAGE = "Salongen er stengt nå";
export const QUEUE_CLOSED_TODAY_MESSAGE = "Køen er stengt for i dag";

@Injectable()
export class ShopsService {
  constructor(
    @InjectRepository(ShopCode)
    private readonly shopCodeRepository: Repository<ShopCode>,
    private readonly audit: AuditService,
  ) {}

  /**
   * Checks that the code exists and is active. It does not count anything: the
   * daily limit is charged by `consumeDailySlot` when a walk-in is actually
   * created, so polling, invalid requests and declined payments use up nothing.
   */
  async validateShopCode(code: string): Promise<ShopCode> {
    const shopCode = await this.shopCodeRepository.findOne({
      where: { code, isActive: true },
    });

    if (!shopCode) {
      throw new UnauthorizedException("Ugyldig salongkode");
    }
    return shopCode;
  }

  /**
   * Takes one of today's walk-in slots in a single atomic UPDATE (no
   * read-then-save, so concurrent requests cannot both take the last slot).
   * Run it in the walk-in's transaction: if the booking fails, the slot is
   * given back by the rollback. The count restarts at Oslo midnight.
   */
  async consumeDailySlot(shopId: string, manager: EntityManager): Promise<void> {
    const isNewDay = "last_booking_time IS NULL OR last_booking_time < :startOfDay";
    const result = await manager
      .createQueryBuilder()
      .update(ShopCode)
      .set({
        todayBookingCount: () => `CASE WHEN ${isNewDay} THEN 1 ELSE today_booking_count + 1 END`,
        lastBookingTime: () => "now()",
      })
      .where("id = :shopId", { shopId })
      .andWhere(`(CASE WHEN ${isNewDay} THEN 0 ELSE today_booking_count END) < daily_booking_limit`)
      .setParameter("startOfDay", startOfOsloDay())
      .execute();

    if (!result.affected) {
      throw new HttpException(DAILY_LIMIT_MESSAGE, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  async createShopCode(shopName: string, code?: string): Promise<ShopCode> {
    // Generate an unguessable code if none is given (crypto, not Math.random).
    const shopCode = code ?? randomBytes(8).toString("hex").toUpperCase();

    const newShopCode = this.shopCodeRepository.create({
      code: shopCode,
      shopName,
    });

    const savedShopCode: ShopCode = await this.shopCodeRepository.save(newShopCode);
    return savedShopCode;
  }

  async deactivateShopCode(code: string): Promise<void> {
    await this.shopCodeRepository.update({ code }, { isActive: false });
  }

  /** Opening status for the customer pages. */
  statusOf(shop: ShopCode, now: Date = new Date()): ShopStatusDto {
    return {
      shopName: shop.shopName,
      privacyContact: shop.privacyContact,
      openingHours: shop.openingHours,
      ...openingStatus(shop, now),
    };
  }

  /** Refuses new walk-ins when the salon is closed or about to close. */
  assertAcceptsWalkIns(shop: ShopCode, now: Date = new Date()): void {
    const status = openingStatus(shop, now);
    if (!status.acceptsWalkIns) {
      throw new ConflictException(status.isOpen ? QUEUE_CLOSED_TODAY_MESSAGE : SALON_CLOSED_MESSAGE);
    }
  }

  /** The salon's settings. The app serves one salon: the oldest active shop code. */
  async getSettings(): Promise<ShopSettingsDto> {
    return toSettings(await this.primaryShop());
  }

  async updateSettings(dto: UpdateShopSettingsDto, actorId: string): Promise<ShopSettingsDto> {
    // Only the open/close times are kept; a missing day is closed.
    const openingHours = Object.fromEntries(
      DAY_NAMES.map((day) => {
        const hours = dto.openingHours[day];
        return [day, hours ? { open: hours.open, close: hours.close } : null];
      }),
    ) as OpeningHours;
    const badDay = invalidDay(openingHours);
    if (badDay) {
      throw new BadRequestException(`${DAY_LABELS[badDay]}: Åpningstiden må være før stengetiden`);
    }

    const shop = await this.primaryShop();
    shop.shopName = dto.shopName;
    shop.dailyBookingLimit = dto.dailyBookingLimit;
    shop.lastJoinMinutesBeforeClose = dto.lastJoinMinutesBeforeClose;
    shop.openingHours = openingHours;
    shop.privacyContact = dto.privacyContact.trim();
    shop.closedDates = [...new Set(dto.closedDates)].sort((a, b) => a.localeCompare(b));
    return this.shopCodeRepository.manager.transaction(async (manager) => {
      const saved: ShopCode = await manager.getRepository(ShopCode).save(shop);
      await this.audit.record(
        { action: "shop_settings.update", actorId, target: { type: "shop", id: shop.id } },
        manager,
      );
      return toSettings(saved);
    });
  }

  private async primaryShop(): Promise<ShopCode> {
    const shop = await this.shopCodeRepository.findOne({
      where: { isActive: true },
      order: { createdAt: "ASC" },
    });
    if (!shop) {
      throw new NotFoundException("Fant ingen aktiv salong");
    }
    return shop;
  }
}

function toSettings(shop: ShopCode): ShopSettingsDto {
  return {
    shopName: shop.shopName,
    dailyBookingLimit: shop.dailyBookingLimit,
    lastJoinMinutesBeforeClose: shop.lastJoinMinutesBeforeClose,
    openingHours: shop.openingHours,
    closedDates: shop.closedDates,
    privacyContact: shop.privacyContact,
  };
}
