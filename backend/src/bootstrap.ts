import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { ValidationPipe } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { AppModule } from "./app.module";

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

  app.enableCors({
    origin: true,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      disableErrorMessages: false,
      validationError: {
        target: false,
        value: false,
      },
    }),
  );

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

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
  console.log(
    `Swagger documentation is available at: http://localhost:${port}/api-docs`,
  );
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
