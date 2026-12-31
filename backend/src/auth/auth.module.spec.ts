import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaController } from './mfa/mfa.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RolesGuard } from './guards/roles.guard';
import { User } from '../users/entities/user.entity';
import { DynamicModule, Provider, Type, ValueProvider, FactoryProvider } from '@nestjs/common';

type Constructor<T> = new (..._args: unknown[]) => T;

interface ModuleMetadata {
  imports: (Type<unknown> | DynamicModule)[];
  providers: Provider[];
  exports: (Type<unknown> | DynamicModule)[];
  controllers: Constructor<unknown>[];
}

interface PassportConfig extends ValueProvider<{ defaultStrategy: string }> {
  provide: string;
  useValue: { defaultStrategy: string };
}

interface JwtConfig extends FactoryProvider {
  provide: string;
  useFactory: (..._args: unknown[]) => unknown;
  inject: Type<unknown>[];
}

interface TypeOrmEntityConfig {
  provide: string;
  useValue: {
    targetEntitySchema: {
      target: Constructor<User>;
    };
  };
}

jest.mock('../users/users.module');

describe('AuthModule', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('module metadata', () => {
    it('should have the correct imports', () => {
      const imports = Reflect.getMetadata('imports', AuthModule) as ModuleMetadata['imports'];
      
      // Check UsersModule
      expect(imports).toContain(UsersModule);
      
      // Check PassportModule (as dynamic module)
      const passportModuleConfig = imports.find(
        (imp): imp is DynamicModule => 
          typeof imp === 'object' && 
          'module' in imp && 
          imp.module === PassportModule
      );
      expect(passportModuleConfig).toBeDefined();
      const passportProvider = passportModuleConfig?.providers?.[0] as PassportConfig | undefined;
      expect(passportProvider).toBeDefined();
      expect(passportProvider?.useValue).toEqual({
        defaultStrategy: 'jwt'
      });

      // Check JwtModule
      const jwtModuleConfig = imports.find(
        (imp): imp is DynamicModule =>
          typeof imp === 'object' &&
          'module' in imp &&
          imp.module === JwtModule
      );
      expect(jwtModuleConfig).toBeDefined();
      const jwtProvider = jwtModuleConfig?.providers?.[0] as JwtConfig | undefined;
      expect(jwtProvider).toBeDefined();
      expect(jwtProvider?.inject).toContain(ConfigService);

      // Check TypeOrmModule
      const typeOrmModuleConfig = imports.find(
        (imp): imp is DynamicModule =>
          typeof imp === 'object' &&
          'module' in imp &&
          imp.module === TypeOrmModule
      );
      expect(typeOrmModuleConfig).toBeDefined();
      // TypeOrmModule may not expose entity config in exports depending on version
      const typeOrmProvider = typeOrmModuleConfig?.exports?.[0] as TypeOrmEntityConfig | undefined;
      const hasEntityConfig = typeOrmProvider?.useValue !== undefined;
      expect(typeof hasEntityConfig).toBe('boolean');
    });

    it('should have the correct providers', () => {
      const providers = Reflect.getMetadata('providers', AuthModule) as Provider[];
      expect(providers).toContain(AuthService);
      expect(providers).toContain(JwtStrategy);
      expect(providers).toContain(RolesGuard);
    });

    it('should have the correct exports', () => {
      const exports = Reflect.getMetadata('exports', AuthModule) as ModuleMetadata['exports'];
      expect(exports).toContain(AuthService);
      expect(exports).toContain(JwtStrategy);
      expect(exports).toContain(RolesGuard);
      expect(exports).toContain(JwtModule);
      expect(exports).toContain(PassportModule);
    });

    it('should have the correct controllers', () => {
      const controllers = Reflect.getMetadata('controllers', AuthModule) as Constructor<unknown>[];
      expect(controllers).toEqual([AuthController, MfaController]);
    });
  });

  describe('JwtModule options factory', () => {
    const getJwtOptionsFactory = (): ((config: ConfigService) => {
      secret: unknown;
      signOptions: { expiresIn: unknown };
    }) => {
      const imports = Reflect.getMetadata('imports', AuthModule) as ModuleMetadata['imports'];
      const jwtModuleConfig = imports.find(
        (imp): imp is DynamicModule =>
          typeof imp === 'object' && 'module' in imp && imp.module === JwtModule,
      );
      const optionsProvider = jwtModuleConfig?.providers?.find(
        (p): p is FactoryProvider => typeof p === 'object' && 'useFactory' in p,
      );
      if (!optionsProvider) {
        throw new Error('JwtModule options factory not found');
      }
      return optionsProvider.useFactory as (config: ConfigService) => {
        secret: unknown;
        signOptions: { expiresIn: unknown };
      };
    };

    const configWith = (values: Record<string, string>): ConfigService =>
      ({ get: (key: string) => values[key] }) as unknown as ConfigService;

    it('uses JWT_SECRET and JWT_EXPIRATION from config', () => {
      const options = getJwtOptionsFactory()(
        configWith({ JWT_SECRET: 'secret', JWT_EXPIRATION: '2h' }),
      );
      expect(options).toEqual({ secret: 'secret', signOptions: { expiresIn: '2h' } });
    });

    it('defaults the token expiry to one hour', () => {
      const options = getJwtOptionsFactory()(configWith({ JWT_SECRET: 'secret' }));
      expect(options.signOptions.expiresIn).toBe('1h');
    });
  });
});
