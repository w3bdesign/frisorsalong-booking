import { ExecutionContext, Logger, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtAuthGuard } from './jwt-auth.guard';
import { Test, TestingModule } from '@nestjs/testing';
import { Observable, of } from 'rxjs';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  interface RequestMock {
    headers: {
      authorization?: string | string[];
    };
  }

  const createMockContext = (request: RequestMock): ExecutionContext => ({
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue(request),
    }),
    getHandler: jest.fn(),
    getClass: jest.fn(),
    getArgs: jest.fn(),
    getArgByIndex: jest.fn(),
    switchToRpc: jest.fn(),
    switchToWs: jest.fn(),
    getType: jest.fn(),
  });

  const testUnauthorizedScenario = (
    scenario: {
      headers: { authorization?: string | string[] },
      expectedError: string
    }
  ) => {
    const context = createMockContext({ headers: scenario.headers });
    expect(() => guard.canActivate(context)).toThrow(
      scenario.expectedError
    );
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [JwtAuthGuard],
    }).compile();

    guard = module.get<JwtAuthGuard>(JwtAuthGuard);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('canActivate', () => {
    const authorizationScenarios = [
      {
        description: 'missing Authorization header',
        headers: {},
        expectedError: 'Authorization-header mangler'
      },
      {
        description: 'non-string Authorization header',
        headers: { authorization: ['Bearer token'] },
        expectedError: 'Ugyldig format på Authorization-header'
      },
      {
        description: 'wrong auth type',
        headers: { authorization: 'Basic token' },
        expectedError: 'Authorization-header må starte med "Bearer "'
      },
      {
        description: 'wrong format',
        headers: { authorization: 'Bearer token extra' },
        expectedError: 'Ugyldig format på Authorization-header'
      },
      {
        description: 'missing token',
        headers: { authorization: 'Bearer ' },
        expectedError: 'Token mangler'
      }
    ];

    authorizationScenarios.forEach(scenario => {
      it(`should throw UnauthorizedException when ${scenario.description}`, () => {
        testUnauthorizedScenario(scenario);
      });
    });

    it('should call super.canActivate when token is valid', () => {
      const context = createMockContext({
        headers: { authorization: 'Bearer valid-token' }
      });

      const superCanActivateSpy = jest
        .spyOn(AuthGuard('jwt').prototype, 'canActivate')
        .mockImplementation(() => true);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(superCanActivateSpy).toHaveBeenCalledWith(context);
    });

    it('should pass through an Observable result from passport', () => {
      const context = createMockContext({
        headers: { authorization: 'Bearer valid-token' }
      });
      const observable = of(true);
      jest
        .spyOn(AuthGuard('jwt').prototype, 'canActivate')
        .mockImplementation(() => observable);

      const result = guard.canActivate(context);

      expect(result).toBe(observable);
      expect(result).toBeInstanceOf(Observable);
    });

    it('should pass through a Promise result from passport', async () => {
      const context = createMockContext({
        headers: { authorization: 'Bearer valid-token' }
      });
      const promise = Promise.resolve(true);
      jest
        .spyOn(AuthGuard('jwt').prototype, 'canActivate')
        .mockImplementation(() => promise);

      const result = guard.canActivate(context);

      expect(result).toBe(promise);
      await expect(result).resolves.toBe(true);
    });

    it('should convert a synchronous passport failure into UnauthorizedException', () => {
      const context = createMockContext({
        headers: { authorization: 'Bearer valid-token' }
      });
      jest
        .spyOn(AuthGuard('jwt').prototype, 'canActivate')
        .mockImplementation(() => {
          throw new Error('strategy exploded');
        });
      const loggerSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      expect(() => guard.canActivate(context)).toThrow(
        new UnauthorizedException('Autentisering feilet'),
      );
      expect(loggerSpy).toHaveBeenCalledWith('Error in canActivate:', expect.any(Error));
    });
  });

  describe('handleRequest', () => {
    type JwtErrorName = 'JsonWebTokenError' | 'TokenExpiredError';
    
    interface JwtError extends Error {
      name: JwtErrorName;
    }

    function createJwtError(message: string, name: JwtErrorName): JwtError {
      const error = new Error(message) as JwtError;
      error.name = name;
      return error;
    }

    const expectHandleRequestToThrow = (
      error: Error | null,
      info: JwtError | null,
      expectedMessage: string
    ): void => {
      let thrownError: Error | undefined;
      try {
        guard.handleRequest(error, false, info);
      } catch (e: unknown) {
        thrownError = e as Error;
      }
      expect(thrownError).toBeDefined();
      expect(thrownError).toBeInstanceOf(Error);
      expect(thrownError?.message).toContain(expectedMessage);
    };

    it('should return user when authentication is successful', () => {
      const user = { id: '1', email: 'test@example.com' };
      const result = guard.handleRequest(null, user, null);
      expect(result).toBe(user);
    });

    const errorScenarios: {
      description: string;
      error: Error | null;
      info: JwtError | null;
      expectedMessage: string;
      expectedType: typeof UnauthorizedException | typeof Error;
    }[] = [
      {
        description: 'user not authenticated',
        error: null,
        info: null,
        expectedMessage: 'Brukeren er ikke autentisert',
        expectedType: UnauthorizedException
      },
      {
        description: 'invalid token format',
        error: null,
        info: createJwtError('invalid token', 'JsonWebTokenError'),
        expectedMessage: 'Ugyldig tokenformat',
        expectedType: UnauthorizedException
      },
      {
        description: 'expired token',
        error: null,
        info: createJwtError('jwt expired', 'TokenExpiredError'),
        expectedMessage: 'Tokenet har utløpt',
        expectedType: UnauthorizedException
      }
    ];

    errorScenarios.forEach(scenario => {
      it(`should throw UnauthorizedException for ${scenario.description}`, () => {
        expectHandleRequestToThrow(scenario.error, scenario.info, scenario.expectedMessage);
      });
    });

    it('should throw original error when error is provided', () => {
      const error = new Error('Custom error');
      let thrownError: Error | undefined;
      try {
        guard.handleRequest(error, false, null);
      } catch (e: unknown) {
        thrownError = e as Error;
      }
      expect(thrownError).toBe(error);
    });

    it('should convert non-Error error to UnauthorizedException', () => {
      const errorMessage = 'string error';
      // Pass a non-Error value to exercise the guard's String(err) branch
      let thrownError: Error | undefined;
      try {
        guard.handleRequest(errorMessage as unknown as Error, false, null);
      } catch (e: unknown) {
        thrownError = e as Error;
      }
      expect(thrownError).toBeDefined();
      expect(thrownError).toBeInstanceOf(UnauthorizedException);
      expect(thrownError?.message).toContain(errorMessage);
    });
  });
});
