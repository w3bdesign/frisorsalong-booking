import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Logger, UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { MfaService } from '../mfa/mfa.service';
import { UsersService } from '../../users/users.service';
import { User, UserRole } from '../../users/entities/user.entity';

interface JwtPayload {
  sub: string;
  email: string;
  ver?: number;
  purpose?: string;
  iat?: number;
  exp?: number;
}

interface MockConfigService {
  get: jest.Mock<string | undefined, [string]>;
}

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let configService: MockConfigService;

  const mockConfigService: MockConfigService = {
    get: jest.fn((key: string) => key === 'JWT_SECRET' ? 'test-secret' : undefined),
  };

  const mockUsersRepository = {
    findOne: jest.fn(),
  };
  const mockUsersService = { isDeactivatedEmployee: jest.fn().mockResolvedValue(false) };
  const mockMfaService = { isEnabled: jest.fn().mockResolvedValue(false) };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtStrategy,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUsersRepository,
        },
        { provide: UsersService, useValue: mockUsersService },
        { provide: MfaService, useValue: mockMfaService },
      ],
    }).compile();

    strategy = module.get<JwtStrategy>(JwtStrategy);
    configService = module.get(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(strategy).toBeDefined();
  });

  it('should use the secret from config service', () => {
    expect(configService.get).toHaveBeenCalledWith('JWT_SECRET');
    expect(configService.get('JWT_SECRET')).toBe('test-secret');
  });

  describe('validate', () => {
    const mockPayload: JwtPayload = {
      sub: 'user-123',
      email: 'test@example.com',
      ver: 2,
    };

    const mockUser: Partial<User> = {
      id: 'user-123',
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      role: UserRole.CUSTOMER,
      tokenVersion: 2,
      mustChangePassword: false,
    };

    it('should return user when payload is valid', async () => {
      mockUsersRepository.findOne.mockResolvedValue(mockUser);

      const result = await strategy.validate(mockPayload);

      expect(result).toEqual({
        id: mockUser.id,
        email: mockUser.email,
        firstName: mockUser.firstName,
        lastName: mockUser.lastName,
        role: mockUser.role,
        mfaEnabled: false,
        setupRequired: null,
      });

      expect(mockUsersRepository.findOne).toHaveBeenCalledWith({
        where: { id: mockPayload.sub },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, tokenVersion: true, mustChangePassword: true },
      });
    });

    it('should throw UnauthorizedException when user is not found', async () => {
      mockUsersRepository.findOne.mockResolvedValue(null);

      await expect(strategy.validate(mockPayload))
        .rejects
        .toThrow(new UnauthorizedException('Fant ikke brukeren'));

      expect(mockUsersRepository.findOne).toHaveBeenCalledWith({
        where: { id: mockPayload.sub },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, tokenVersion: true, mustChangePassword: true },
      });
    });

    it('should throw UnauthorizedException when payload is invalid', async () => {
      const invalidPayload = {} as JwtPayload;

      await expect(strategy.validate(invalidPayload))
        .rejects
        .toThrow(new UnauthorizedException('Ugyldig innhold i token'));

      expect(mockUsersRepository.findOne).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when payload is missing required fields', async () => {
      const incompletePayload: Partial<JwtPayload> = { iat: 123456789 };

      await expect(strategy.validate(incompletePayload as JwtPayload))
        .rejects
        .toThrow(new UnauthorizedException('Ugyldig innhold i token'));

      expect(mockUsersRepository.findOne).not.toHaveBeenCalled();
    });

    it('should handle repository errors gracefully', async () => {
      const dbError = new Error('Database connection failed');
      mockUsersRepository.findOne.mockRejectedValue(dbError);

      const loggerSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      const promise = strategy.validate(mockPayload);
      await expect(promise).rejects.toThrow(new UnauthorizedException('Validering av token feilet'));
      // The database message is logged on the server, never sent to the client.
      expect(loggerSpy).toHaveBeenCalledWith('Token validation failed', expect.stringContaining('Database connection failed'));

      expect(mockUsersRepository.findOne).toHaveBeenCalledWith({
        where: { id: mockPayload.sub },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, tokenVersion: true, mustChangePassword: true },
      });

      loggerSpy.mockRestore();
    });

    it('should throw UnauthorizedException when the stored user is incomplete', async () => {
      mockUsersRepository.findOne.mockResolvedValue({ ...mockUser, firstName: undefined });

      await expect(strategy.validate(mockPayload))
        .rejects
        .toThrow(new UnauthorizedException('Ugyldige brukerdata'));
    });

    it.each([1, undefined])('refuses a token from before the password changed (version %s)', async (ver) => {
      mockUsersRepository.findOne.mockResolvedValue(mockUser);

      await expect(strategy.validate({ ...mockPayload, ver }))
        .rejects
        .toThrow(new UnauthorizedException('Økten er avsluttet. Logg inn på nytt.'));
    });

    it('refuses an MFA challenge used as a session', async () => {
      await expect(strategy.validate({ ...mockPayload, purpose: 'mfa' }))
        .rejects
        .toThrow(new UnauthorizedException('Ugyldig innhold i token'));
      expect(mockUsersRepository.findOne).not.toHaveBeenCalled();
    });

    it.each([
      [false, 'mfa'],
      [true, null],
    ])('tells the guard what an admin with MFA %s must set up', async (mfaEnabled, setupRequired) => {
      mockUsersRepository.findOne.mockResolvedValue({ ...mockUser, role: UserRole.ADMIN });
      mockMfaService.isEnabled.mockResolvedValueOnce(mfaEnabled);

      await expect(strategy.validate(mockPayload)).resolves.toMatchObject({ mfaEnabled, setupRequired });
    });

    it('refuses a deactivated employee', async () => {
      mockUsersRepository.findOne.mockResolvedValue(mockUser);
      mockUsersService.isDeactivatedEmployee.mockResolvedValueOnce(true);

      await expect(strategy.validate(mockPayload))
        .rejects
        .toThrow(new UnauthorizedException('Kontoen er deaktivert'));
      expect(mockUsersService.isDeactivatedEmployee).toHaveBeenCalledWith('user-123');
    });

    it('should use a generic message when a non-Error value is thrown', async () => {
      mockUsersRepository.findOne.mockRejectedValue('connection reset');
      const loggerSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      await expect(strategy.validate(mockPayload))
        .rejects
        .toThrow(new UnauthorizedException('Validering av token feilet'));
      expect(loggerSpy).toHaveBeenCalledWith('Token validation failed', 'connection reset');

      loggerSpy.mockRestore();
    });
  });

  describe('constructor', () => {
    const usersRepository = mockUsersRepository as never;

    it('should refuse to start without JWT_SECRET', () => {
      const config = { get: () => undefined } as unknown as ConfigService;

      expect(() => new JwtStrategy(config, usersRepository, mockUsersService as never, mockMfaService as never)).toThrow(
        'JWT_SECRET is not configured',
      );
    });

  });
});
