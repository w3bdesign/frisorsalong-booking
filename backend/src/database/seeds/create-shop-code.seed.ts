import { DataSource } from "typeorm";
import { ShopCode } from "../../shops/entities/shop-code.entity";

/**
 * Creates the shop code the public walk-in and payment flows send in the
 * `x-shop-code` header. Uses SHOP_CODE (default "SHOP123", the frontend's
 * default VITE_SHOP_CODE); does nothing if the code already exists.
 */
export const createShopCode = async (dataSource: DataSource): Promise<void> => {
  const repository = dataSource.getRepository(ShopCode);
  const code = process.env.SHOP_CODE ?? "SHOP123";

  const existing = await repository.findOne({ where: { code } });
  if (existing) {
    console.log(`Shop code ${code} already exists`);
    return;
  }

  await repository.save(repository.create({ code, shopName: process.env.SHOP_NAME ?? "Frisørsalong" }));
  console.log(`Created shop code ${code}`);
};
