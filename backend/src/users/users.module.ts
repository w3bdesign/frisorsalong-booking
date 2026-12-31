import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditModule } from "../audit/audit.module";
import { Employee } from "../employees/entities/employee.entity";
import { User } from "./entities/user.entity";
import { UsersService } from "./users.service";
import { WalkInRetentionService } from "./walk-in-retention.service";

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([User, Employee])],
  providers: [UsersService, WalkInRetentionService],
  controllers: [],
  exports: [TypeOrmModule, UsersService],
})
export class UsersModule {}
