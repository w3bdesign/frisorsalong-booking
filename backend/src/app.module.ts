import { ClassSerializerInterceptor, Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { BookingsModule } from "./bookings/bookings.module";
import { EmployeesModule } from "./employees/employees.module";
import { ServicesModule } from "./services/services.module";
import { OrdersModule } from "./orders/orders.module";
import { ShopsModule } from "./shops/shops.module";
import { PaymentsModule } from "./payments/payments.module";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ScheduleModule } from "@nestjs/schedule";
import { HealthModule } from "./health/health.module";
import { GLOBAL_RATE_LIMIT, RATE_LIMIT_MESSAGE } from "./config/rate-limits";
import { join } from "node:path";
import { databaseSsl } from "./config/database-ssl";
import { validateEnv } from "./config/env.validation";
import { UnexpectedErrorFilter } from "./config/unexpected-error.filter";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: "postgres",
        url: configService.get("DATABASE_URL"),
        entities: [join(__dirname, "**", "*.entity{.ts,.js}")],
        synchronize: false,
        logging: configService.get("NODE_ENV") === "development",
        ssl: databaseSsl(configService.get<string>("DATABASE_SSL")),
      }),
      inject: [ConfigService],
    }),
    AuditModule,
    AuthModule,
    UsersModule,
    BookingsModule,
    EmployeesModule,
    ServicesModule,
    OrdersModule,
    ShopsModule,
    PaymentsModule,
    HealthModule,
    // In-memory counters: fine for one API instance. Several instances need a
    // shared store (e.g. Redis) to enforce one limit between them.
    ThrottlerModule.forRoot({
      throttlers: [GLOBAL_RATE_LIMIT],
      errorMessage: RATE_LIMIT_MESSAGE,
    }),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Applies @Exclude() on entities (e.g. User.password) to every response.
    { provide: APP_INTERCEPTOR, useClass: ClassSerializerInterceptor },
    { provide: APP_FILTER, useClass: UnexpectedErrorFilter },
  ],
})
export class AppModule {}
