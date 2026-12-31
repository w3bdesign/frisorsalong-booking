import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { UsersModule } from "../users/users.module";
import { AuditModule } from "../audit/audit.module";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { RolesGuard } from "./guards/roles.guard";
import { MfaController } from "./mfa/mfa.controller";
import { MfaService } from "./mfa/mfa.service";
import { UserMfa } from "./mfa/user-mfa.entity";
import { User } from "../users/entities/user.entity";

@Module({
  imports: [
    AuditModule,
    UsersModule,
    PassportModule.register({ defaultStrategy: "jwt" }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get("JWT_SECRET"),
        signOptions: {
          expiresIn: configService.get("JWT_EXPIRATION") ?? "1h",
        },
      }),
    }),
    TypeOrmModule.forFeature([User, UserMfa]),
  ],
  providers: [AuthService, MfaService, JwtStrategy, RolesGuard],
  controllers: [AuthController, MfaController],
  exports: [AuthService, JwtStrategy, RolesGuard, JwtModule, PassportModule],
})
export class AuthModule {}
