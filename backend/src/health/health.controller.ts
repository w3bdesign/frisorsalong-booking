import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";

@ApiTags("App")
@SkipThrottle()
@Controller("health")
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  /** Readiness: 200 when the database answers, 503 otherwise. `/api/health` is the liveness check. */
  @Get("ready")
  @HealthCheck()
  @ApiOperation({ summary: "Readiness check (includes the database)" })
  ready(): Promise<HealthCheckResult> {
    return this.health.check([() => this.db.pingCheck("database", { timeout: 3000 })]);
  }
}
