import { HttpException, HttpStatus, Injectable, UnauthorizedException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";
import { randomBytes } from "node:crypto";
import { ShopCode } from "./entities/shop-code.entity";
import { startOfOsloDay } from "../config/time";

export const DAILY_LIMIT_MESSAGE = "Dagens grense for bestillinger er nådd";

@Injectable()
export class ShopsService {
  constructor(
    @InjectRepository(ShopCode)
    private readonly shopCodeRepository: Repository<ShopCode>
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

  async updateDailyLimit(code: string, limit: number): Promise<void> {
    await this.shopCodeRepository.update(
      { code },
      { dailyBookingLimit: limit }
    );
  }
}
