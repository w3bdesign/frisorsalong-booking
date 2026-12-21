import { ValidationPipe, INestApplication } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder, OpenAPIObject } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { NestFactory } from "@nestjs/core";
import { bootstrap, corsOrigin, startApplication, swaggerEnabled, trustProxyHops } from "./bootstrap";

// Mock all external modules
jest.mock("@nestjs/typeorm", () => ({
  TypeOrmModule: {
    forRoot: jest.fn().mockReturnValue({}),
    forRootAsync: jest.fn().mockReturnValue({}),
    forFeature: jest.fn().mockReturnValue({}),
  },
  getRepositoryToken: jest.fn(),
  InjectRepository: () => jest.fn(),
}));

jest.mock("@nestjs/config", () => ({
  ConfigModule: {
    forRoot: jest.fn().mockReturnValue({}),
  },
  ConfigService: jest.fn().mockImplementation(() => ({
    get: jest.fn().mockImplementation((key: string) => {
      if (key === "cache") {
        return {
          host: "localhost",
          port: 6379,
          ttl: 300,
        };
      }
      return null;
    }),
  })),
}));

// Mock feature modules
jest.mock("./auth/auth.module", () => ({
  AuthModule: jest.fn().mockReturnValue({}),
}));

jest.mock("./users/users.module", () => ({
  UsersModule: jest.fn().mockReturnValue({}),
}));

jest.mock("./employees/employees.module", () => ({
  EmployeesModule: jest.fn().mockReturnValue({}),
}));

jest.mock("./services/services.module", () => ({
  ServicesModule: jest.fn().mockReturnValue({}),
}));

jest.mock("./bookings/bookings.module", () => ({
  BookingsModule: jest.fn().mockReturnValue({}),
}));

// Mock app module
jest.mock("./app.module", () => ({
  AppModule: jest.fn().mockReturnValue({}),
}));

type MockNestApp = {
  [_K in keyof INestApplication]: jest.Mock;
};

interface SwaggerSetupOptions {
  swaggerOptions: {
    persistAuthorization: boolean;
    docExpansion: string;
    filter: boolean;
    showRequestDuration: boolean;
  };
}

describe("Bootstrap", () => {
  let app: MockNestApp;
  const mockSwaggerDoc: OpenAPIObject = {
    openapi: "3.0.0",
    paths: {},
    components: {},
    info: {
      title: "Test API",
      version: "1.0",
    },
  };

  beforeEach(() => {
    // Reset modules before each test
    jest.resetModules();

    // Create a more complete mock implementation of INestApplication
    app = {
      enableCors: jest.fn().mockReturnThis(),
      useGlobalPipes: jest.fn().mockReturnThis(),
      listen: jest.fn().mockResolvedValue(undefined),
      init: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
      get: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      useGlobalFilters: jest.fn().mockReturnThis(),
      useGlobalInterceptors: jest.fn().mockReturnThis(),
      useGlobalGuards: jest.fn().mockReturnThis(),
      use: jest.fn().mockReturnThis(),
      setGlobalPrefix: jest.fn().mockReturnThis(),
      enableVersioning: jest.fn().mockReturnThis(),
      getUrl: jest.fn().mockReturnThis(),
      useWebSocketAdapter: jest.fn().mockReturnThis(),
      connectMicroservice: jest.fn().mockReturnThis(),
      getMicroservices: jest.fn().mockReturnThis(),
      getHttpServer: jest.fn().mockReturnThis(),
      startAllMicroservices: jest.fn().mockReturnThis(),
      stopAllMicroservices: jest.fn().mockReturnThis(),
      createNestApplication: jest.fn().mockReturnThis(),
      registerRequestByName: jest.fn().mockReturnThis(),
      registerRequestById: jest.fn().mockReturnThis(),
      flushLogs: jest.fn().mockReturnThis(),
      getHttpAdapter: jest.fn().mockReturnThis(),
      resolve: jest.fn().mockReturnThis(),
      registerRequestByContextId: jest.fn().mockReturnThis(),
      useLogger: jest.fn().mockReturnThis(),
      enableShutdownHooks: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
    } as unknown as MockNestApp;

    jest
      .spyOn(NestFactory, "create")
      .mockResolvedValue(app);
    jest.spyOn(SwaggerModule, "createDocument").mockReturnValue(mockSwaggerDoc);
    jest.spyOn(SwaggerModule, "setup").mockReturnValue(undefined);
    jest.spyOn(DocumentBuilder.prototype, "setTitle").mockReturnThis();
    jest.spyOn(DocumentBuilder.prototype, "setDescription").mockReturnThis();
    jest.spyOn(DocumentBuilder.prototype, "setVersion").mockReturnThis();
    jest.spyOn(DocumentBuilder.prototype, "addBearerAuth").mockReturnThis();
    jest.spyOn(DocumentBuilder.prototype, "build").mockReturnThis();

    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should create NestJS application", async () => {
    await bootstrap();
    expect(NestFactory.create).toHaveBeenCalledWith(AppModule, { rawBody: true });
  });

  it("trusts the configured number of proxies, and none by default", async () => {
    const appWithSet = app as unknown as { set: jest.Mock };
    delete process.env.TRUST_PROXY;
    await bootstrap();
    expect(appWithSet.set).not.toHaveBeenCalled();

    process.env.TRUST_PROXY = "1";
    await bootstrap();
    expect(appWithSet.set).toHaveBeenCalledWith("trust proxy", 1);
    delete process.env.TRUST_PROXY;
  });

  it.each([
    [undefined, undefined],
    ["", undefined],
    ["0", undefined],
    ["-1", undefined],
    ["1.5", undefined],
    ["yes", undefined],
    ["2", 2],
  ])("trustProxyHops(%p) is %p", (value, expected) => {
    expect(trustProxyHops(value)).toBe(expected);
  });

  it("allows cross-origin requests only from the app's own address, and shuts down cleanly", async () => {
    process.env.PUBLIC_APP_URL = "https://salong.no/";
    try {
      await bootstrap();
    } finally {
      // Assigning undefined would store the string "undefined".
      delete process.env.PUBLIC_APP_URL;
    }
    expect(app.setGlobalPrefix).toHaveBeenCalledWith("api");
    expect(app.enableCors).toHaveBeenCalledWith({
      origin: "https://salong.no",
      methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
      credentials: true,
    });
    expect(app.enableShutdownHooks).toHaveBeenCalled();
  });

  it("corsOrigin is same-origin only when no public address is set", () => {
    expect(corsOrigin(undefined)).toBe(false);
    expect(corsOrigin("https://salong.no/admin")).toBe("https://salong.no");
  });

  it.each([
    [{ NODE_ENV: "development" }, true],
    [{ NODE_ENV: "production" }, false],
    [{ NODE_ENV: "production", SWAGGER_ENABLED: "true" }, true],
  ])("swaggerEnabled(%p) is %p", (env, expected) => {
    expect(swaggerEnabled(env)).toBe(expected);
  });

  it("does not publish the API description in production", async () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await bootstrap();
    } finally {
      process.env.NODE_ENV = original ?? "test";
    }
    expect(SwaggerModule.setup).not.toHaveBeenCalled();
  });

  it("should set up global validation pipe", async () => {
    await bootstrap();
    expect(app.useGlobalPipes).toHaveBeenCalledWith(expect.any(ValidationPipe));

    const validationPipeCalls = app.useGlobalPipes.mock.calls as [ValidationPipe][];
    if (!validationPipeCalls.length) {
      throw new Error("Expected at least one validation pipe call");
    }
    const validationPipe = validationPipeCalls[0][0];
    expect(validationPipe).toBeInstanceOf(ValidationPipe);
  });

  it("should set up Swagger documentation", async () => {
    await bootstrap();

    expect(DocumentBuilder.prototype.setTitle).toHaveBeenCalledWith(
      "Hair Salon Booking API"
    );
    expect(DocumentBuilder.prototype.setDescription).toHaveBeenCalledWith(
      "API documentation for the Hair Salon Booking System"
    );
    expect(DocumentBuilder.prototype.setVersion).toHaveBeenCalledWith("1.0");
    expect(DocumentBuilder.prototype.addBearerAuth).toHaveBeenCalledWith(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        name: "JWT",
        description: "Enter JWT token",
        in: "header",
      },
      "JWT-auth"
    );
    expect(DocumentBuilder.prototype.build).toHaveBeenCalled();
    expect(SwaggerModule.createDocument).toHaveBeenCalled();

    const setupMock = SwaggerModule.setup as jest.Mock;
    const setupCalls = setupMock.mock.calls as [string, INestApplication, OpenAPIObject, SwaggerSetupOptions][];
    if (!setupCalls.length) {
      throw new Error("Expected at least one Swagger setup call");
    }

    const [path, setupApp, document, options] = setupCalls[0];

    expect(path).toBe("api-docs");
    expect(setupApp).toBe(app);
    expect(document).toEqual<OpenAPIObject>({
      openapi: "3.0.0",
      paths: {},
      components: {},
      info: {
        title: expect.any(String) as string,
        version: expect.any(String) as string,
      },
    });
    expect(options).toEqual<SwaggerSetupOptions>({
      swaggerOptions: {
        persistAuthorization: true,
        docExpansion: "none",
        filter: true,
        showRequestDuration: true,
      },
    });
  });

  it("should listen on the configured port", async () => {
    const originalEnv = process.env.PORT;
    process.env.PORT = "4000";

    await bootstrap();
    expect(app.listen).toHaveBeenCalledWith("4000");

    process.env.PORT = originalEnv;
  });

  it("should use default port 3000 when PORT env is not set", async () => {
    const originalEnv = process.env.PORT;
    delete process.env.PORT;

    await bootstrap();
    expect(app.listen).toHaveBeenCalledWith(3000);

    process.env.PORT = originalEnv;
  });
});

describe("startApplication", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("starts the API without exiting", async () => {
    const listen = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(NestFactory, "create").mockResolvedValue({
      setGlobalPrefix: jest.fn(),
      enableCors: jest.fn(),
      enableShutdownHooks: jest.fn(),
      useGlobalPipes: jest.fn(),
      listen,
    } as unknown as INestApplication);
    jest.spyOn(SwaggerModule, "createDocument").mockReturnValue({} as OpenAPIObject);
    jest.spyOn(SwaggerModule, "setup").mockReturnValue(undefined);
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    const exit = jest.spyOn(process, "exit").mockImplementation(() => undefined as never);

    await startApplication();

    expect(listen).toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });

  it("logs the error and exits with code 1 when startup fails", async () => {
    const failure = new Error("port in use");
    jest.spyOn(NestFactory, "create").mockRejectedValue(failure);
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const exit = jest.spyOn(process, "exit").mockImplementation(() => undefined as never);

    await startApplication();

    expect(error).toHaveBeenCalledWith("Failed to start application:", failure);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
