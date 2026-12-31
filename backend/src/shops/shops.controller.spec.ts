import { BadRequestException } from "@nestjs/common";
import { ShopsController } from "./shops.controller";
import { ShopsService } from "./shops.service";
import { ShopCode } from "./entities/shop-code.entity";
import { RequestWithShop } from "./guards/shop-code.guard";
import { User } from "../users/entities/user.entity";
import { ShopSettingsDto, ShopStatusDto, UpdateShopSettingsDto } from "./dto/shop-settings.dto";

describe("ShopsController", () => {
  const status = { isOpen: true } as ShopStatusDto;
  const settings = { shopName: "Frisørsalong" } as ShopSettingsDto;
  const shopsService = {
    statusOf: jest.fn().mockReturnValue(status),
    getSettings: jest.fn().mockResolvedValue(settings),
    updateSettings: jest.fn().mockResolvedValue(settings),
  };
  const controller = new ShopsController(shopsService as unknown as ShopsService);

  beforeEach(() => jest.clearAllMocks());

  it("returns the opening status for the request's shop", () => {
    const shop = { id: "shop-1" } as ShopCode;
    expect(controller.status({ shop } as RequestWithShop)).toBe(status);
    expect(shopsService.statusOf).toHaveBeenCalledWith(shop);
  });

  it("requires shop information", () => {
    expect(() => controller.status({} as RequestWithShop)).toThrow(BadRequestException);
  });

  it("reads and saves the settings", async () => {
    const dto = { shopName: "Ny" } as UpdateShopSettingsDto;
    await expect(controller.settings()).resolves.toBe(settings);
    await expect(controller.updateSettings(dto, { id: "admin-1" } as User)).resolves.toBe(settings);
    expect(shopsService.updateSettings).toHaveBeenCalledWith(dto, "admin-1");
  });
});
