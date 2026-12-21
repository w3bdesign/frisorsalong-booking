import { Controller, Get, Redirect } from "@nestjs/common";
import { AppService } from "./app.service";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { ConfigService } from "@nestjs/config";
import { PaymentMode, readPaymentMode } from "./config/payment-mode";

@ApiTags('App')
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get API information' })
  getInfo(): string {
    return this.appService.getHello();
  }

  @Get('docs')
  @ApiOperation({ summary: 'Redirect to API documentation' })
  @Redirect('/api-docs')
  getDocs(): void {
    // This method is intentionally empty as the @Redirect decorator handles the redirection
  }

  @Get('config')
  @ApiOperation({ summary: 'Public settings the customer pages need (how walk-ins pay)' })
  getConfig(): { paymentMode: PaymentMode } {
    return { paymentMode: readPaymentMode(this.configService) };
  }

  @Get('health')
  @SkipThrottle()
  @ApiOperation({ summary: 'Liveness check (the process is up); see /health/ready for the database' })
  healthCheck(): { status: string } {
    return { status: 'ok' };
  }
}
