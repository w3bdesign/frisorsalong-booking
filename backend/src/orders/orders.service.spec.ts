import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, FindOneOptions } from 'typeorm';
import { OrdersService } from './orders.service';
import { AuditService } from '../audit/audit.service';
import { Order } from './entities/order.entity';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { EmployeesService } from '../employees/employees.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Employee } from '../employees/entities/employee.entity';

describe('OrdersService', () => {
  let service: OrdersService;
  let orderRepository: Repository<Order>;
  let bookingRepository: Repository<Booking>;
  let employeesService: EmployeesService;

  const mockOrder: Order = {
    id: 'order-1',
    totalAmount: 100,
    completedAt: new Date(),
    booking: {
      id: 'booking-1',
      customer: { id: 'customer-1' },
      employee: { 
        id: 'employee-1',
        user: { id: 'user-1' }
      } as Employee,
      service: { id: 'service-1' },
      totalPrice: 100,
      status: BookingStatus.COMPLETED,
    } as Booking,
  } as Order;

  const mockBooking: Booking = {
    id: 'booking-1',
    customer: { id: 'customer-1' },
    employee: { 
      id: 'employee-1',
      user: { id: 'user-1' }
    } as Employee,
    service: { id: 'service-1' },
    totalPrice: 100,
    status: BookingStatus.CONFIRMED,
  } as Booking;

  const mockEmployee: Employee = {
    id: 'employee-1',
    user: { id: 'user-1' },
  } as Employee;

  interface OrderWhere {
    id?: string;
    booking?: {
      employee?: {
        id?: string;
      };
    };
  }

  const mockOrderRepository = {
    create: jest.fn().mockImplementation((dto: Partial<Order>): Order => ({
      ...dto,
      id: 'order-1',
    } as Order)),
    save: jest.fn().mockImplementation((order: Order): Promise<Order> => Promise.resolve(order)),
    find: jest.fn().mockImplementation((): Promise<Order[]> => Promise.resolve([mockOrder])),
    findOne: jest.fn().mockImplementation((options: FindOneOptions<Order>): Promise<Order | null> => {
      if (!options.where) return Promise.resolve(null);

      const whereCondition = options.where as OrderWhere;
      
      // Check if this is a findOneByEmployee call
      if (whereCondition.id === 'order-1' && 
          whereCondition.booking?.employee?.id === 'employee-1') {
        return Promise.resolve(mockOrder);
      }
      
      // Check if this is a regular findOne call
      if (whereCondition.id === 'order-1' && !whereCondition.booking) {
        return Promise.resolve(mockOrder);
      }
      
      return Promise.resolve(null);
    }),
  };

  const mockBookingRepository = {
    findOne: jest.fn().mockImplementation((): Promise<Booking> => Promise.resolve(mockBooking)),
    save: jest.fn().mockImplementation((booking: Booking): Promise<Booking> => Promise.resolve(booking)),
  };

  const manager = {
    getRepository: (entity: unknown) => (entity === Booking ? mockBookingRepository : mockOrderRepository),
  };
  Object.assign(mockOrderRepository, {
    manager: { transaction: (work: (value: typeof manager) => unknown) => work(manager) },
  });
  const mockAudit = { record: jest.fn() };

  const mockEmployeesService = {
    findByUserId: jest.fn().mockImplementation((): Promise<Employee> => Promise.resolve(mockEmployee)),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        {
          provide: getRepositoryToken(Order),
          useValue: mockOrderRepository,
        },
        {
          provide: getRepositoryToken(Booking),
          useValue: mockBookingRepository,
        },
        {
          provide: EmployeesService,
          useValue: mockEmployeesService,
        },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    orderRepository = module.get<Repository<Order>>(getRepositoryToken(Order));
    bookingRepository = module.get<Repository<Booking>>(getRepositoryToken(Booking));
    employeesService = module.get<EmployeesService>(EmployeesService);

    // Reset all mocks before each test
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createFromBooking', () => {
    it('records who completed the booking, in the same transaction', async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce({ ...mockBooking });

      await service.createFromBooking('booking-1', 'admin-1');

      expect(mockAudit.record).toHaveBeenCalledWith(
        { action: 'order.create', actorId: 'admin-1', target: { type: 'order', id: 'order-1' } },
        manager,
      );
    });

    it.each([
      BookingStatus.AWAITING_PAYMENT,
      BookingStatus.CANCELLED,
      BookingStatus.COMPLETED,
      BookingStatus.NO_SHOW,
    ])('refuses to turn a %s booking into an order', async (status) => {
      mockBookingRepository.findOne.mockResolvedValueOnce({ ...mockBooking, status });
      mockBookingRepository.save.mockClear();

      await expect(service.createFromBooking('booking-1', 'admin-1')).rejects.toThrow(BadRequestException);
      expect(mockBookingRepository.save).not.toHaveBeenCalled();
    });

    it('completes a pending booking', async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce({
        ...mockBooking,
        status: BookingStatus.PENDING,
      });

      await expect(service.createFromBooking('booking-1', 'admin-1')).resolves.toBeDefined();
    });

    it('should create an order from a confirmed booking', async () => {
      const result = await service.createFromBooking('booking-1', 'admin-1');

      expect(result).toMatchObject({
        id: expect.any(String) as string,
        totalAmount: mockOrder.totalAmount,
        completedAt: expect.any(Date) as Date,
        booking: {
          ...mockOrder.booking,
          status: BookingStatus.COMPLETED,
        },
      });

      expect(bookingRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'booking-1' },
        relations: { customer: true, employee: true, service: true },
      });
      expect(bookingRepository.save).toHaveBeenCalledWith({
        ...mockBooking,
        status: BookingStatus.COMPLETED,
      });
      expect(orderRepository.create).toHaveBeenCalled();
      expect(orderRepository.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException if booking does not exist', async () => {
      jest.spyOn(bookingRepository, 'findOne').mockResolvedValueOnce(null);

      await expect(service.createFromBooking('non-existent', 'admin-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(bookingRepository.findOne).toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return an array of orders', async () => {
      const result = await service.findAll();

      expect(result).toEqual([mockOrder]);
      expect(orderRepository.find).toHaveBeenCalledWith({
        relations: { booking: { customer: true, employee: { user: true }, service: true } },
        order: { completedAt: 'DESC' },
      });
    });
  });

  describe('findAllByEmployee', () => {
    it('should return orders for a specific employee', async () => {
      const result = await service.findAllByEmployee('user-1');

      expect(result).toEqual([mockOrder]);
      expect(employeesService.findByUserId).toHaveBeenCalledWith('user-1');
      expect(orderRepository.find).toHaveBeenCalledWith({
        where: {
          booking: {
            employee: {
              id: mockEmployee.id,
            },
          },
        },
        relations: { booking: { customer: true, employee: { user: true }, service: true } },
        order: { completedAt: 'DESC' },
      });
    });
  });

  describe('findOne', () => {
    it('should return an order by id', async () => {
      const result = await service.findOne('order-1');

      expect(result).toEqual(mockOrder);
      expect(orderRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'order-1' },
        relations: { booking: { customer: true, employee: { user: true }, service: true } },
      });
    });

    it('should throw NotFoundException if order does not exist', async () => {
      jest.spyOn(orderRepository, 'findOne').mockResolvedValueOnce(null);

      await expect(service.findOne('non-existent')).rejects.toBeInstanceOf(NotFoundException);
      expect(orderRepository.findOne).toHaveBeenCalled();
    });
  });

  describe('findOneByEmployee', () => {
    it('should return an order for a specific employee', async () => {
      const result = await service.findOneByEmployee('order-1', 'user-1');

      expect(result).toEqual(mockOrder);
      expect(employeesService.findByUserId).toHaveBeenCalledWith('user-1');
      expect(orderRepository.findOne).toHaveBeenCalledWith({
        where: {
          id: 'order-1',
          booking: {
            employee: {
              id: mockEmployee.id,
            },
          },
        },
        relations: { booking: { customer: true, employee: { user: true }, service: true } },
      });
    });

    it('should throw NotFoundException if order does not exist', async () => {
      jest.spyOn(orderRepository, 'findOne').mockResolvedValueOnce(null);

      await expect(service.findOneByEmployee('non-existent', 'user-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(orderRepository.findOne).toHaveBeenCalled();
    });
  });
});
