import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { BookingsModule } from "../bookings/bookings.module";
import { Booking } from "../bookings/entities/booking.entity";
import { ShopsModule } from "../shops/shops.module";
import { Payment } from "./entities/payment.entity";
import { PAYMENT_PROVIDER } from "./payment-provider.interface";
import { createPaymentProvider } from "./payment-provider.factory";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, Booking]),
    BookingsModule,
    ShopsModule,
    AuthModule,
  ],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService],
      useFactory: createPaymentProvider,
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
