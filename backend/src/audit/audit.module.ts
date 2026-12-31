import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditController } from "./audit.controller";
import { AuditEvent } from "./audit-event.entity";
import { AuditRetentionService } from "./audit-retention.service";
import { AuditService } from "./audit.service";

/** Doesn't import AuthModule, which imports this one; the route guards need nothing from it. */
@Module({
  imports: [TypeOrmModule.forFeature([AuditEvent])],
  controllers: [AuditController],
  providers: [AuditService, AuditRetentionService],
  exports: [AuditService],
})
export class AuditModule {}
