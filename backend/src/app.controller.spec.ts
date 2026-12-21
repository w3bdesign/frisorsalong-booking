import { Test, TestingModule } from "@nestjs/testing";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { ConfigService } from "@nestjs/config";

describe("AppController", () => {
  let appController: AppController;
  let appService: AppService;
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: AppService,
          useValue: {
            getHello: jest.fn().mockReturnValue("Hello World!"),
          },
        },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue("online") } },
      ],
    }).compile();

    // Use type assertion here since we know these types are correct
    // based on our module configuration
    appController = module.get(AppController);
    appService = module.get(AppService);

    // Verify the instances are correct
    if (!(appController instanceof AppController)) {
      throw new Error('Failed to get AppController instance');
    }
    if (typeof appService.getHello !== 'function') {
      throw new Error('Invalid AppService instance: getHello method not found');
    }
  });

  describe("config", () => {
    it("tells the customer pages how walk-ins pay", () => {
      expect(appController.getConfig()).toEqual({ paymentMode: "online" });
    });
  });

  describe("root", () => {
    it('should return API information', () => {
      const mockGetHello = jest.spyOn(appService, 'getHello');
      expect(appController.getInfo()).toBe("Hello World!");
      expect(mockGetHello).toHaveBeenCalled();
    });
  });

  describe("docs", () => {
    it('should have a docs endpoint that redirects', () => {
      // The @Redirect decorator does the work; the handler itself returns nothing.
      expect(() => {
        appController.getDocs();
      }).not.toThrow();
    });
  });

  describe("health", () => {
    it('should return ok status', () => {
      expect(appController.healthCheck()).toEqual({ status: 'ok' });
    });
  });
});
