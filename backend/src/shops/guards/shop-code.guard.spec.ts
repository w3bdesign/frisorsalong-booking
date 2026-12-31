import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { DEFAULT_OPENING_HOURS } from "../opening-hours";
import { ShopCodeGuard } from './shop-code.guard';
import { ShopsService } from '../shops.service';
import { Test } from '@nestjs/testing';
import { ShopCode } from '../entities/shop-code.entity';

// Helper functions to reduce nesting
const createMockContext = (headers: Record<string, string | string[]> = {}): ExecutionContext => ({
  switchToHttp: () => ({
    getRequest: () => ({
      headers,
    }),
  }),
}) as ExecutionContext;

const createMockShopCode = (overrides: Partial<ShopCode> = {}): ShopCode => ({
  id: '1',
  code: 'TEST123',
  shopName: 'Test Shop',
  isActive: true,
  dailyBookingLimit: 100,
  todayBookingCount: 0,
  lastBookingTime: new Date(),
  openingHours: DEFAULT_OPENING_HOURS,
  closedDates: [],
  privacyContact: "",
  lastJoinMinutesBeforeClose: 30,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe('ShopCodeGuard', () => {
  let guard: ShopCodeGuard;
  const mockValidateShopCode = jest.fn();
  const mockShopsService = {
    validateShopCode: mockValidateShopCode,
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ShopCodeGuard,
        {
          provide: ShopsService,
          useValue: mockShopsService,
        },
      ],
    }).compile();

    guard = moduleRef.get<ShopCodeGuard>(ShopCodeGuard);
    
    // Clear mock calls between tests
    mockValidateShopCode.mockReset();
  });

  test('guard should be defined', () => {
    expect(guard).toBeDefined();
  });

  test('allows access with valid shop code', async () => {
    // Arrange
    const mockShopCode = createMockShopCode();
    const mockContext = createMockContext({ 'x-shop-code': 'TEST123' });
    mockValidateShopCode.mockResolvedValue(mockShopCode);

    // Act
    const result = await guard.canActivate(mockContext);

    // Assert
    expect(result).toBe(true);
    expect(mockValidateShopCode).toHaveBeenCalledWith('TEST123');
  });

  test('throws UnauthorizedException when shop code header is missing', async () => {
    // Arrange
    const mockContext = createMockContext();

    // Act & Assert
    await expect(guard.canActivate(mockContext))
      .rejects
      .toBeInstanceOf(UnauthorizedException);
    
    expect(mockValidateShopCode).not.toHaveBeenCalled();
  });

  test('throws UnauthorizedException when shop code is invalid', async () => {
    // Arrange
    const mockContext = createMockContext({ 'x-shop-code': 'INVALID' });
    mockValidateShopCode.mockRejectedValue(new UnauthorizedException());

    // Act & Assert
    await expect(guard.canActivate(mockContext))
      .rejects
      .toBeInstanceOf(UnauthorizedException);
    
    expect(mockValidateShopCode).toHaveBeenCalledWith('INVALID');
  });

  test('uses the first value when the shop code header is repeated', async () => {
    const mockShopCode = createMockShopCode();
    mockValidateShopCode.mockResolvedValue(mockShopCode);

    const result = await guard.canActivate(
      createMockContext({ 'x-shop-code': ['FIRST', 'SECOND'] }),
    );

    expect(result).toBe(true);
    expect(mockValidateShopCode).toHaveBeenCalledWith('FIRST');
  });

  test('attaches the validated shop to the request', async () => {
    const mockShopCode = createMockShopCode();
    mockValidateShopCode.mockResolvedValue(mockShopCode);
    const request: { headers: Record<string, string>; shop?: ShopCode } = {
      headers: { 'x-shop-code': 'TEST123' },
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as ExecutionContext;

    await guard.canActivate(context);

    expect(request.shop).toBe(mockShopCode);
  });

  test('uses a generic message when validation fails with a non-Error value', async () => {
    mockValidateShopCode.mockRejectedValue('rate limited');

    await expect(
      guard.canActivate(createMockContext({ 'x-shop-code': 'TEST123' })),
    ).rejects.toThrow(new UnauthorizedException('Ugyldig salongkode'));
  });
});
