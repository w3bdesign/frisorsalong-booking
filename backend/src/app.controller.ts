import { Controller, Get, Redirect } from "@nestjs/common";
import { AppService } from "./app.service";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";

@ApiTags('App')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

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

  @Get('health')
  @SkipThrottle()
  @ApiOperation({ summary: 'Liveness check (the process is up); see /health/ready for the database' })
  healthCheck(): { status: string } {
    return { status: 'ok' };
  }
}
