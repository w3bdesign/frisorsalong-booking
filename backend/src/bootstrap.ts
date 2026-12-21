import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { createValidationPipe } from "./config/validation";

export async function bootstrap(): Promise<void> {
  // rawBody lets payment webhooks verify signatures over the exact bytes received.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // Behind a reverse proxy (nginx in Docker), rate limits must see the client's
  // IP from X-Forwarded-For. Only set TRUST_PROXY when a proxy is in front:
  // otherwise clients could spoof the header.
  const trustProxy = trustProxyHops(process.env.TRUST_PROXY);
  if (trustProxy !== undefined) app.set("trust proxy", trustProxy);

  // Set global prefix for all routes
  app.setGlobalPrefix('api');

  // The app calls the API on its own origin (nginx in Docker, the Vite proxy in
  // development), so cross-origin requests are only allowed from PUBLIC_APP_URL.
  app.enableCors({
    origin: corsOrigin(process.env.PUBLIC_APP_URL),
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    credentials: true,
  });

  // Close the HTTP server and database connections cleanly on SIGTERM (restarts, deploys).
  app.enableShutdownHooks();

  app.useGlobalPipes(createValidationPipe());

  const port = process.env.PORT ?? 3000;
  if (swaggerEnabled(process.env)) {
    setUpSwagger(app);
    console.log(`Swagger documentation is available at: http://localhost:${String(port)}/api-docs`);
  }

  await app.listen(port);
  console.log(`Application is running on: http://localhost:${String(port)}`);
}

/** The API description is for developers: off in production unless SWAGGER_ENABLED=true. */
export function swaggerEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV !== "production" || env.SWAGGER_ENABLED === "true";
}

/** The browser origin allowed to call the API cross-origin, or false for same-origin only. */
export function corsOrigin(publicAppUrl: string | undefined): string | false {
  return publicAppUrl ? new URL(publicAppUrl).origin : false;
}

function setUpSwagger(app: NestExpressApplication): void {
  const config = new DocumentBuilder()
    .setTitle("Hair Salon Booking API")
    .setDescription("API documentation for the Hair Salon Booking System")
    .setVersion("1.0")
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        name: "JWT",
        description: "Enter JWT token",
        in: "header",
      },
      "JWT-auth",
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api-docs", app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: "none",
      filter: true,
      showRequestDuration: true,
    },
  });
}

/** Parses TRUST_PROXY as the number of proxies in front of the API; unset or invalid means none. */
export function trustProxyHops(value: string | undefined): number | undefined {
  const hops = Number(value);
  return value && Number.isInteger(hops) && hops > 0 ? hops : undefined;
}

/** Starts the API and exits the process if startup fails. */
export async function startApplication(): Promise<void> {
  try {
    await bootstrap();
  } catch (err: unknown) {
    console.error("Failed to start application:", err);
    process.exit(1);
  }
}
