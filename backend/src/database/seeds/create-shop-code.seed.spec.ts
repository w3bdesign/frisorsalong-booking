import { DataSource } from "typeorm";
import { ShopCode } from "../../shops/entities/shop-code.entity";
import { createShopCode } from "./create-shop-code.seed";

describe("createShopCode", () => {
  const repository = {
    findOne: jest.fn(),
    create: jest.fn((value: Partial<ShopCode>) => value),
    save: jest.fn(),
  };
  const dataSource = { getRepository: jest.fn(() => repository) } as unknown as DataSource;
  const env = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    delete process.env.SHOP_CODE;
    delete process.env.SHOP_NAME;
  });

  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it("creates the default demo shop code", async () => {
    repository.findOne.mockResolvedValue(null);

    await createShopCode(dataSource);

    expect(repository.findOne).toHaveBeenCalledWith({ where: { code: "SHOP123" } });
    expect(repository.save).toHaveBeenCalledWith({ code: "SHOP123", shopName: "Frisørsalong" });
  });

  it("uses SHOP_CODE and SHOP_NAME when set", async () => {
    process.env.SHOP_CODE = "OSLO1";
    process.env.SHOP_NAME = "Salong Oslo";
    repository.findOne.mockResolvedValue(null);

    await createShopCode(dataSource);

    expect(repository.save).toHaveBeenCalledWith({ code: "OSLO1", shopName: "Salong Oslo" });
  });

  it("leaves an existing code alone", async () => {
    repository.findOne.mockResolvedValue({ code: "SHOP123" });

    await createShopCode(dataSource);

    expect(repository.save).not.toHaveBeenCalled();
  });
});
