import { DataSource, DataSourceOptions } from "typeorm";
import { createDataSource, runSeedCli, runSeeds } from "./run-seeds";
import { createAdminUser } from "./create-admin-user.seed";
import { createInitialData } from "./create-initial-data.seed";
import { createSampleBookings } from "./create-sample-bookings.seed";
import { createSampleOrders } from "./create-sample-orders.seed";

jest.mock("typeorm", () => {
  const actualTypeorm = jest.requireActual<typeof import("typeorm")>("typeorm");
  return {
    ...actualTypeorm,
    DataSource: jest.fn().mockImplementation((options: { url?: string }) => {
      if (options.url === "invalid-url") {
        throw new Error("Invalid URL format");
      }
      return {
        options,
        initialize: jest.fn().mockResolvedValue(undefined),
        destroy: jest.fn().mockResolvedValue(undefined),
        getRepository: jest.fn(() => ({ count: jest.fn().mockResolvedValue(0) })),
      };
    }),
  };
});

// Mock the seed functions with explicit factories to avoid loading actual modules
// (create-sample-bookings.seed imports @faker-js/faker which is ESM-only)
jest.mock("./create-admin-user.seed", () => ({
  createAdminUser: jest.fn(),
}));
jest.mock("./create-initial-data.seed", () => ({
  createInitialData: jest.fn(),
}));
jest.mock("./create-shop-code.seed", () => ({
  createShopCode: jest.fn(),
}));
jest.mock("./create-sample-bookings.seed", () => ({
  createSampleBookings: jest.fn(),
}));
jest.mock("./create-sample-orders.seed", () => ({
  createSampleOrders: jest.fn(),
}));

describe("run-seeds", () => {
  // Create a minimal mock of DataSource with required properties
  const createMockDataSource = (): DataSource =>
    ({
      name: "default",
      options: {} as DataSourceOptions,
      isInitialized: false,
      initialize: jest.fn().mockResolvedValue(undefined),
      destroy: jest.fn().mockResolvedValue(undefined),
      isConnected: false,
      close: jest.fn().mockResolvedValue(undefined),
      connect: jest.fn().mockResolvedValue(undefined),
      createEntityManager: jest.fn(),
      createQueryRunner: jest.fn(),
      getMetadata: jest.fn(),
      hasMetadata: jest.fn(),
      getRepository: jest.fn(() => ({ count: jest.fn().mockResolvedValue(0) })),
      getTreeRepository: jest.fn(),
      getMongoRepository: jest.fn(),
      transaction: jest.fn(),
      driver: {},
      manager: {},
      mongoManager: undefined,
      sqljsManager: undefined,
      namingStrategy: {},
      entityMetadatas: [],
      subscribers: [],
      migrations: [],
      logger: console,
      metadataTableName: "typeorm_metadata",
      queryResultCache: null,
      relationLoader: {},
      relationIdLoader: {},
    }) as unknown as DataSource;

  const mockDataSource = createMockDataSource();

  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    console.log = jest.fn();
    console.error = jest.fn();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe("createDataSource", () => {
    it("should create a DataSource when DATABASE_URL is set", () => {
      process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/db";
      const dataSource = createDataSource();
      expect(dataSource).toBeDefined();
      expect((dataSource.options as { url?: string }).url).toBe(
        process.env.DATABASE_URL
      );
    });

    it("should throw error when DATABASE_URL is not set", () => {
      delete process.env.DATABASE_URL;
      expect(() => createDataSource()).toThrow(
        "DATABASE_URL environment variable is not set"
      );
    });

    it("should handle DataSource creation errors", () => {
      process.env.DATABASE_URL = "invalid-url";
      expect(() => createDataSource()).toThrow(
        /Failed to create DataSource/
      );
    });
  });

  describe("runSeeds", () => {
    it("should run all seeds successfully", async () => {
      (createAdminUser as jest.Mock).mockResolvedValue(undefined);
      (createInitialData as jest.Mock).mockResolvedValue(undefined);
      (createSampleBookings as jest.Mock).mockResolvedValue(undefined);
      (createSampleOrders as jest.Mock).mockResolvedValue(undefined);

      const result = await runSeeds(mockDataSource);

      expect(createAdminUser).toHaveBeenCalledWith(mockDataSource);
      expect(createInitialData).toHaveBeenCalledWith(mockDataSource);
      expect(createSampleBookings).toHaveBeenCalledWith(mockDataSource);
      expect(createSampleOrders).toHaveBeenCalledWith(mockDataSource);
      expect(result).toBe(true);
    });

    it("skips sample bookings and orders in production", async () => {
      const original = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";
      try {
        await runSeeds(mockDataSource);
      } finally {
        process.env.NODE_ENV = original ?? "test";
      }

      expect(createInitialData).toHaveBeenCalled();
      expect(createSampleBookings).not.toHaveBeenCalled();
      expect(createSampleOrders).not.toHaveBeenCalled();
    });

    it("skips sample bookings and orders when bookings already exist", async () => {
      jest.mocked(mockDataSource.getRepository).mockReturnValueOnce({
        count: jest.fn().mockResolvedValue(5),
      } as never);

      await runSeeds(mockDataSource);

      expect(createInitialData).toHaveBeenCalled();
      expect(createSampleBookings).not.toHaveBeenCalled();
      expect(createSampleOrders).not.toHaveBeenCalled();
    });

    it("should handle initialization error", async () => {
      const errorDataSource = createMockDataSource();
      errorDataSource.initialize = jest
        .fn()
        .mockRejectedValue(new Error("Init failed"));

      await expect(runSeeds(errorDataSource)).rejects.toThrow(
        "Seed operation failed: Init failed"
      );
    });

    it("should handle seed operation errors", async () => {
      const mockError = new Error("Seed operation failed");
      (createAdminUser as jest.Mock).mockRejectedValue(mockError);

      await expect(runSeeds(mockDataSource)).rejects.toThrow(
        "Seed operation failed: Seed operation failed"
      );
    });

    it("should handle non-Error objects in catch blocks", async () => {
      // Mock createInitialData to reject with a string
      (createInitialData as jest.Mock).mockRejectedValue("String error");

      // Reset other mocks to resolve successfully
      (createAdminUser as jest.Mock).mockResolvedValue(undefined);
      (createSampleBookings as jest.Mock).mockResolvedValue(undefined);
      (createSampleOrders as jest.Mock).mockResolvedValue(undefined);

      await expect(runSeeds(mockDataSource)).rejects.toThrow(
        "Seed operation failed: String error"
      );
    });

    it("should report an unknown error for values that are neither Errors nor strings", async () => {
      (createAdminUser as jest.Mock).mockRejectedValue({ code: 42 });

      await expect(runSeeds(mockDataSource)).rejects.toThrow(
        "Seed operation failed: Unknown error"
      );
      expect(console.error).toHaveBeenCalledWith("Error running seeds:", "Unknown error");
    });
  });
});

describe("runSeedCli", () => {
  const originalUrl = process.env.DATABASE_URL;
  let exit: jest.SpyInstance;
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    exit = jest.spyOn(process, "exit").mockImplementation(() => undefined as never);
    jest.mocked(createAdminUser).mockResolvedValue(undefined);
    jest.mocked(createInitialData).mockResolvedValue(undefined);
    jest.mocked(createSampleBookings).mockResolvedValue({ total: 0, confirmed: 0, pending: 0, cancelled: 0 });
    jest.mocked(createSampleOrders).mockResolvedValue(undefined);
  });

  afterEach(() => {
    process.env.DATABASE_URL = originalUrl;
    jest.restoreAllMocks();
  });

  it("seeds, closes the connection and exits with 0", async () => {
    process.env.DATABASE_URL = "postgres://localhost/test";

    await runSeedCli();

    expect(createAdminUser).toHaveBeenCalled();
    const dataSource = jest.mocked(DataSource).mock.results.at(-1)?.value as { destroy: jest.Mock };
    expect(dataSource.destroy).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("exits with 1 when a seed fails", async () => {
    process.env.DATABASE_URL = "postgres://localhost/test";
    jest.mocked(createAdminUser).mockRejectedValueOnce(new Error("boom"));

    await runSeedCli();

    expect(consoleError).toHaveBeenCalledWith("Seed process failed:", expect.stringContaining("boom"));
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("exits with 1 when no database is configured", async () => {
    delete process.env.DATABASE_URL;

    await runSeedCli();

    expect(consoleError).toHaveBeenCalledWith(
      "Failed to create DataSource:",
      expect.stringContaining("DATABASE_URL"),
    );
    expect(exit).toHaveBeenCalledWith(1);
    expect(createAdminUser).not.toHaveBeenCalled();
  });
});
