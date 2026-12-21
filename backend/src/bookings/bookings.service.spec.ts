import { In, QueryFailedError } from "typeorm";
import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { BookingsService } from "./bookings.service";
import { Booking, BookingStatus } from "./entities/booking.entity";
import { UsersService } from "../users/users.service";
import { EmployeesService } from "../employees/employees.service";
import { ServicesService } from "../services/services.service";
import { ShopsService } from "../shops/shops.service";
import { CreateBookingDto } from "./dto/create-booking.dto";
import { CreateWalkInBookingDto } from "./dto/create-walk-in-booking.dto";
import { UpdateBookingDto } from "./dto/update-booking.dto";
import { NotFoundException, BadRequestException, UnprocessableEntityException } from "@nestjs/common";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { DEFAULT_OPENING_HOURS } from "../shops/opening-hours";
import { User, UserRole } from "../users/entities/user.entity";

interface MockUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: UserRole;
  phoneNumber: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface FindOneOptions {
  where: { id: string };
  relations: Record<string, unknown>;
}

interface FindOptions {
  where: unknown;
  relations: Record<string, unknown>;
  order: { startTime: "ASC" | "DESC" };
}

interface MockBooking {
  id: string;
  customer?: Partial<MockUser>;
  service?: { id: string; duration: number };
  employee?: { id: string };
  status?: BookingStatus;
  startTime?: Date;
  endTime?: Date;
  notes?: string;
  totalPrice?: number;
  cancelledAt?: Date;
  cancellationReason?: string;
}

const mockBookingRepository = {
  count: jest.fn().mockResolvedValue(0),
  create: jest.fn().mockImplementation(
    (dto: Partial<Booking>): MockBooking => ({
      id: "booking1",
      ...dto,
    })
  ),
  save: jest
    .fn()
    .mockImplementation(
      (booking: MockBooking): Promise<MockBooking> =>
        Promise.resolve({ ...booking })
    ),
  findOne: jest
    .fn()
    .mockImplementation(
      (): Promise<MockBooking | null> => Promise.resolve({ id: "booking1" })
    ),
  find: jest
    .fn()
    .mockImplementation(
      (): Promise<MockBooking[]> => Promise.resolve([{ id: "booking1" }])
    ),
};

const mockUserRepository = {
  create: jest.fn((user: Partial<MockUser>) => user),
  save: jest.fn(),
};

// Writes that must be atomic go through a transaction's entity manager, which
// hands out these same repository mocks.
const mockManager = {
  query: jest.fn().mockResolvedValue([]),
  getRepository: jest.fn((entity: unknown) =>
    entity === User ? mockUserRepository : mockBookingRepository
  ),
};
Object.assign(mockBookingRepository, {
  manager: {
    transaction: jest.fn(
      (work: (manager: typeof mockManager) => Promise<unknown>) => work(mockManager)
    ),
  },
});

const mockUsersService = {
  findOne: jest.fn(),
};

const mockEmployeesService = {
  findOne: jest.fn(),
  findAll: jest.fn(),
  isAvailable: jest.fn(),
};

const mockServicesService = {
  findOne: jest.fn(),
};

const mockShopsService = {
  consumeDailySlot: jest.fn().mockResolvedValue(undefined),
  assertAcceptsWalkIns: jest.fn(),
};

async function createTestModule(): Promise<TestingModule> {
  const module = await Test.createTestingModule({
    providers: [
      BookingsService,
      {
        provide: getRepositoryToken(Booking),
        useValue: mockBookingRepository,
      },
      {
        provide: UsersService,
        useValue: mockUsersService,
      },
      {
        provide: EmployeesService,
        useValue: mockEmployeesService,
      },
      {
        provide: ServicesService,
        useValue: mockServicesService,
      },
      {
        provide: ShopsService,
        useValue: mockShopsService,
      },
    ],
  }).compile();
  return module;
}

describe("BookingsService", () => {
  let service: BookingsService;

  beforeEach(async () => {
    const module = await createTestModule();
    service = module.get<BookingsService>(BookingsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("createWalkIn", () => {
    const mockShop = {
      id: "shop1",
      code: "SHOP1",
      shopName: "Test Shop",
      isActive: true,
      dailyBookingLimit: 100,
      lastBookingTime: new Date(),
      todayBookingCount: 0,
      openingHours: DEFAULT_OPENING_HOURS,
      closedDates: [],
      lastJoinMinutesBeforeClose: 30,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockService = { id: "service1", duration: 30, price: 50 };
    const mockEmployee = { id: "emp1", isActive: true };
    const mockCustomer = { id: "cust1" };
    const createWalkInDto: CreateWalkInBookingDto = {
      serviceId: "service1",
      firstName: "John",
      phoneNumber: "1234567890",
    };

    it("should create a walk-in booking successfully", async () => {
      mockUserRepository.save.mockResolvedValue(mockCustomer);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.findAll.mockResolvedValue([mockEmployee]);
      mockBookingRepository.count.mockResolvedValue(0);
      const newBooking: MockBooking = { id: "booking1" };
      mockBookingRepository.create.mockReturnValue(newBooking);
      mockBookingRepository.save.mockResolvedValue(newBooking);

      const result = await service.createWalkIn(createWalkInDto, mockShop);

      expect(result).toBeDefined();
      expect(mockUserRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ firstName: "John", lastName: "(drop-in)", role: UserRole.CUSTOMER })
      );
      expect(mockUserRepository.save).toHaveBeenCalled();
      // Customer and booking are written in one transaction
      const transaction = (mockBookingRepository as unknown as {
        manager: { transaction: jest.Mock };
      }).manager.transaction;
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(mockServicesService.findOne).toHaveBeenCalledWith(
        createWalkInDto.serviceId
      );
      expect(mockBookingRepository.save).toHaveBeenCalled();
      expect(mockBookingRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: BookingStatus.PENDING,
          totalPrice: mockService.price,
          idempotencyKey: null,
        })
      );
      // Takes one of today's slots inside the same transaction
      expect(mockShopsService.consumeDailySlot).toHaveBeenCalledWith("shop1", mockManager);
    });

    it("stores the idempotency key it is given", async () => {
      mockUserRepository.save.mockResolvedValue(mockCustomer);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.findAll.mockResolvedValue([mockEmployee]);
      mockBookingRepository.count.mockResolvedValue(0);
      mockBookingRepository.create.mockReturnValue({ id: "booking1" });
      mockBookingRepository.save.mockResolvedValue({ id: "booking1" });

      await service.createWalkIn(createWalkInDto, mockShop, BookingStatus.CONFIRMED, undefined, "key-1");

      expect(mockBookingRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: BookingStatus.CONFIRMED, idempotencyKey: "key-1" })
      );
    });

    it("gives walk-ins created in the same millisecond different emails", async () => {
      jest.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
      mockUserRepository.save.mockResolvedValue(mockCustomer);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.findAll.mockResolvedValue([mockEmployee]);
      mockBookingRepository.count.mockResolvedValue(0);
      mockBookingRepository.create.mockReturnValue({ id: "booking1" });
      mockBookingRepository.save.mockResolvedValue({ id: "booking1" });
      mockUserRepository.create.mockClear();

      await service.createWalkIn(createWalkInDto, mockShop);
      await service.createWalkIn(createWalkInDto, mockShop);

      const emails = mockUserRepository.create.mock.calls.map(
        ([user]) => (user as { email: string }).email
      );
      expect(emails).toHaveLength(2);
      expect(emails[0]).not.toBe(emails[1]);
      jest.restoreAllMocks();
    });

    it("should use the given status for the online payment flow", async () => {
      mockUserRepository.save.mockResolvedValue(mockCustomer);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.findAll.mockResolvedValue([mockEmployee]);
      mockBookingRepository.count.mockResolvedValue(0);
      mockBookingRepository.create.mockReturnValue({ id: "booking1" });
      mockBookingRepository.save.mockResolvedValue({ id: "booking1" });

      await service.createWalkIn(
        createWalkInDto,
        mockShop,
        BookingStatus.AWAITING_PAYMENT
      );

      expect(mockBookingRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: BookingStatus.AWAITING_PAYMENT })
      );
    });

    it("should assign the active employee with the fewest bookings", async () => {
      mockUserRepository.save.mockResolvedValue(mockCustomer);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.findAll.mockResolvedValue([
        { id: "busy", isActive: true },
        { id: "inactive", isActive: false },
        { id: "free", isActive: true },
      ]);
      // Today's active bookings are counted once per active employee, in order: busy, free
      mockBookingRepository.count.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
      mockBookingRepository.create.mockReturnValue({ id: "booking1" });
      mockBookingRepository.save.mockResolvedValue({ id: "booking1" });

      await service.createWalkIn(createWalkInDto, mockShop);

      expect(mockBookingRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ employee: { id: "free", isActive: true } })
      );
      // Only today's bookings that are still in the queue count towards the load
      expect(mockBookingRepository.count).toHaveBeenCalledWith({
        where: {
          employee: { id: "busy" },
          status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
          startTime: expect.anything() as unknown,
        },
      });
    });

    it("should throw NotFoundException when service not found", async () => {
      mockServicesService.findOne.mockRejectedValue(
        new NotFoundException("Service not found")
      );

      await expect(
        service.createWalkIn(createWalkInDto, mockShop)
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("should throw BadRequestException when no active employees", async () => {
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.findAll.mockResolvedValue([]);

      await expect(
        service.createWalkIn(createWalkInDto, mockShop)
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockUserRepository.save).not.toHaveBeenCalled();
    });

    it("joins the caller's transaction when given an entity manager", async () => {
      mockUserRepository.save.mockResolvedValue(mockCustomer);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.findAll.mockResolvedValue([mockEmployee]);
      mockBookingRepository.count.mockResolvedValue(0);
      mockBookingRepository.save.mockResolvedValue({ id: "booking1" });

      await service.createWalkIn(
        createWalkInDto,
        mockShop,
        BookingStatus.AWAITING_PAYMENT,
        mockManager as never
      );

      const transaction = (mockBookingRepository as unknown as {
        manager: { transaction: jest.Mock };
      }).manager.transaction;
      expect(transaction).not.toHaveBeenCalled();
      expect(mockManager.getRepository).toHaveBeenCalledWith(User);
    });
  });

  describe("create", () => {
    const mockCustomer = { id: "cust1" };
    const mockEmployee = { id: "emp1" };
    const mockService = { id: "service1", duration: 30, price: 50 };
    const createBookingDto: CreateBookingDto = {
      customerId: "cust1",
      employeeId: "emp1",
      serviceId: "service1",
      startTime: new Date().toISOString(),
      notes: "Test booking",
    };

    it("should create a booking successfully", async () => {
      mockUsersService.findOne.mockResolvedValue(mockCustomer);
      mockEmployeesService.findOne.mockResolvedValue(mockEmployee);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.isAvailable.mockResolvedValue(true);
      const newBooking: MockBooking = { id: "booking1" };
      mockBookingRepository.create.mockReturnValue(newBooking);
      mockBookingRepository.save.mockResolvedValue(newBooking);

      const result = await service.create(createBookingDto);

      expect(result).toBeDefined();
      expect(mockUsersService.findOne).toHaveBeenCalledWith(
        createBookingDto.customerId
      );
      expect(mockEmployeesService.findOne).toHaveBeenCalledWith(
        createBookingDto.employeeId
      );
      expect(mockServicesService.findOne).toHaveBeenCalledWith(
        createBookingDto.serviceId
      );
      expect(mockBookingRepository.save).toHaveBeenCalled();
      // Availability is checked under the employee's schedule lock, in the same transaction
      expect(mockManager.query).toHaveBeenCalledWith(
        expect.stringContaining("pg_advisory_xact_lock"),
        ["employee-schedule:emp1"]
      );
      expect(mockEmployeesService.isAvailable).toHaveBeenCalledWith(
        "emp1",
        expect.any(Date),
        expect.any(Date),
        undefined,
        mockManager
      );
    });

    it("should throw NotFoundException when customer not found", async () => {
      mockUsersService.findOne.mockRejectedValue(
        new NotFoundException("Customer not found")
      );

      await expect(service.create(createBookingDto)).rejects.toBeInstanceOf(
        NotFoundException
      );
    });

    it("should throw BadRequestException when employee not available", async () => {
      mockUsersService.findOne.mockResolvedValue(mockCustomer);
      mockEmployeesService.findOne.mockResolvedValue(mockEmployee);
      mockServicesService.findOne.mockResolvedValue(mockService);
      mockEmployeesService.isAvailable.mockResolvedValue(false);

      await expect(service.create(createBookingDto)).rejects.toBeInstanceOf(
        BadRequestException
      );
    });
  });

  describe("findOne", () => {
    it("should return a booking when found", async () => {
      const mockBooking: MockBooking = { id: "booking1" };
      mockBookingRepository.findOne.mockResolvedValue(mockBooking);

      const result = await service.findOne("booking1");

      expect(result).toBe(mockBooking);
      const expectedOptions: FindOneOptions = {
        where: { id: "booking1" },
        relations: { customer: true, employee: { user: true }, service: true },
      };
      expect(mockBookingRepository.findOne).toHaveBeenCalledWith(
        expectedOptions
      );
    });

    it("should throw NotFoundException when booking not found", async () => {
      mockBookingRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne("booking1")).rejects.toBeInstanceOf(
        NotFoundException
      );
    });
  });

  describe("findByEmployee", () => {
    it("returns the employee's bookings with their relations", async () => {
      mockBookingRepository.find.mockResolvedValueOnce([{ id: "booking1" }]);

      await expect(service.findByEmployee("emp1")).resolves.toEqual([{ id: "booking1" }]);
      expect(mockBookingRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { employee: { id: "emp1" } } })
      );
    });
  });

  describe("update", () => {
    const mockBooking = {
      id: "booking1",
      service: { id: "service1" },
      employee: { id: "emp1" },
    };
    const newStartTime = new Date().toISOString();
    const updateDto: UpdateBookingDto = {
      startTime: newStartTime,
    };

    it("should update booking successfully", async () => {
      mockBookingRepository.findOne.mockResolvedValue(mockBooking);
      mockServicesService.findOne.mockResolvedValue({ duration: 30 });
      mockEmployeesService.isAvailable.mockResolvedValue(true);
      const updatedBooking: MockBooking = {
        id: mockBooking.id,
        startTime: new Date(newStartTime),
        service: { id: mockBooking.service.id, duration: 30 },
        employee: { id: mockBooking.employee.id },
      };
      mockBookingRepository.save.mockResolvedValue(updatedBooking);

      const result = await service.update("booking1", updateDto);

      expect(result).toBeDefined();
      expect(mockBookingRepository.save).toHaveBeenCalled();
      expect(mockManager.query).toHaveBeenCalledWith(
        expect.stringContaining("pg_advisory_xact_lock"),
        ["employee-schedule:emp1"]
      );
      expect(mockEmployeesService.isAvailable).toHaveBeenCalledWith(
        "emp1",
        expect.any(Date),
        expect.any(Date),
        "booking1",
        mockManager
      );
    });

    it("should update other fields without re-checking availability", async () => {
      mockBookingRepository.findOne.mockResolvedValue({ ...mockBooking });
      mockBookingRepository.save.mockImplementation(
        (booking: MockBooking): Promise<MockBooking> => Promise.resolve(booking)
      );

      const result = await service.update("booking1", { notes: "Kommer 5 min sent" });

      expect(result).toEqual(
        expect.objectContaining({ id: "booking1", notes: "Kommer 5 min sent" })
      );
      expect(mockServicesService.findOne).not.toHaveBeenCalled();
      expect(mockEmployeesService.isAvailable).not.toHaveBeenCalled();
    });

    it("keeps startTime a Date, applies only editable fields and ignores display fields", async () => {
      mockBookingRepository.findOne.mockResolvedValue({ ...mockBooking, status: "pending" });
      mockServicesService.findOne.mockResolvedValue({ duration: 30 });
      mockEmployeesService.isAvailable.mockResolvedValue(true);
      mockBookingRepository.save.mockImplementation(
        (booking: MockBooking): Promise<MockBooking> => Promise.resolve(booking)
      );
      const startTime = "2030-01-01T10:00:00.000Z";

      const result = (await service.update("booking1", {
        startTime,
        status: BookingStatus.CONFIRMED,
        cancellationReason: "n/a",
        id: "spoofed",
        customerName: "Someone else",
      })) as unknown as MockBooking & { customerName?: string; cancellationReason?: string };

      expect(result.startTime).toEqual(new Date(startTime));
      expect(result.startTime).toBeInstanceOf(Date);
      expect(result.status).toBe(BookingStatus.CONFIRMED);
      expect(result.cancellationReason).toBe("n/a");
      expect(result.id).toBe("booking1");
      expect(result.customerName).toBeUndefined();
    });

    it("should throw BadRequestException when employee not available for new time", async () => {
      mockBookingRepository.findOne.mockResolvedValue(mockBooking);
      mockServicesService.findOne.mockResolvedValue({ duration: 30 });
      mockEmployeesService.isAvailable.mockResolvedValue(false);

      await expect(service.update("booking1", updateDto)).rejects.toBeInstanceOf(
        BadRequestException
      );
    });
  });

  describe("cancel", () => {
    it("should cancel booking successfully", async () => {
      const mockBooking: MockBooking = { id: "booking1" };
      const reason = "Test reason";
      const expectedSavedBooking = {
        id: mockBooking.id,
        status: BookingStatus.CANCELLED,
        cancelledAt: expect.any(Date) as Date,
        cancellationReason: reason,
      };

      mockBookingRepository.findOne.mockResolvedValue(mockBooking);
      mockBookingRepository.save.mockImplementation(
        (booking: MockBooking): Promise<MockBooking> => Promise.resolve(booking)
      );

      const result = await service.cancel("booking1", reason);

      expect(result.status).toBe(BookingStatus.CANCELLED);
      expect(result.cancellationReason).toBe(reason);
      expect(mockBookingRepository.save).toHaveBeenCalledWith(
        expectedSavedBooking
      );
    });
  });

  describe("findUpcoming", () => {
    it("should return upcoming bookings", async () => {
      const mockBookings: MockBooking[] = [
        { id: "booking1" },
        { id: "booking2" },
      ];
      mockBookingRepository.find.mockResolvedValue(mockBookings);

      const result = await service.findUpcoming();

      expect(result).toEqual(mockBookings);
      const expectedFindOptions: FindOptions = {
        where: expect.any(Object),
        relations: { customer: true, employee: { user: true }, service: true },
        order: { startTime: "ASC" },
      };
      expect(mockBookingRepository.find).toHaveBeenCalledWith(
        expectedFindOptions
      );
    });
  });

  describe("findByCustomer", () => {
    it("should return the customer's bookings newest first", async () => {
      const mockBookings: MockBooking[] = [{ id: "booking1" }];
      mockBookingRepository.find.mockResolvedValue(mockBookings);

      const result = await service.findByCustomer("cust1");

      expect(result).toEqual(mockBookings);
      expect(mockBookingRepository.find).toHaveBeenCalledWith({
        where: { customer: { id: "cust1" } },
        relations: { customer: true, employee: { user: true }, service: true },
        order: { startTime: "DESC" },
      });
    });
  });

  describe("getUpcomingCount", () => {
    it("should return upcoming count and customers", async () => {
      const mockBookings: Partial<Booking>[] = [
        {
          id: "booking1",
          customer: {
            id: "user1",
            firstName: "John",
            lastName: "Doe",
            email: "john@example.com",
            password: "password",
            role: UserRole.CUSTOMER,
            phoneNumber: "1234567890",
            createdAt: new Date(),
            updatedAt: new Date(),
            hashPassword: jest.fn(),
            validatePassword: jest.fn().mockResolvedValue(true),
          },
          service: {
            id: "service1",
            name: "Haircut",
            description: "Basic haircut",
            duration: 30,
            price: 50,
            isActive: true,
            employees: [],
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        {
          id: "booking2",
          customer: {
            id: "user2",
            firstName: "Jane",
            lastName: "Doe",
            email: "jane@example.com",
            password: "password",
            role: UserRole.CUSTOMER,
            phoneNumber: "0987654321",
            createdAt: new Date(),
            updatedAt: new Date(),
            hashPassword: jest.fn(),
            validatePassword: jest.fn().mockResolvedValue(true),
          },
          service: {
            id: "service2",
            name: "Styling",
            description: "Hair styling",
            duration: 45,
            price: 75,
            isActive: true,
            employees: [],
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      ];
      mockBookingRepository.find.mockResolvedValue(mockBookings);

      const result = await service.getUpcomingCount();

      expect(result.count).toBe(2);
      expect(result.customers).toHaveLength(2);
      expect(result.customers[1].estimatedWaitingTime).toBe(30); // First booking's duration
    });
  });

  describe("queue", () => {
    const shop = { id: "shop1", shopName: "Test Shop" } as ShopCode;
    const dto = { serviceId: "service1", firstName: "Kari" };
    const ticket = { id: "b1", firstName: "Kari", serviceName: "Klipp", status: BookingStatus.CONFIRMED, position: 1, estimatedWaitingTime: 0 };
    const stored = (overrides: Record<string, unknown> = {}) => ({
      id: "b9",
      service: { id: "service1" },
      customer: { firstName: "Kari", phoneNumber: null },
      ...overrides,
    });
    const uniqueViolation = () =>
      new QueryFailedError("INSERT", [], Object.assign(new Error("duplicate"), { code: "23505", constraint: "UQ_bookings_idempotency_key" }));

    let createWalkIn: jest.SpyInstance;
    let getQueueTicket: jest.SpyInstance;

    beforeEach(() => {
      createWalkIn = jest.spyOn(service, "createWalkIn").mockResolvedValue({ id: "b1" } as Booking);
      getQueueTicket = jest.spyOn(service, "getQueueTicket").mockResolvedValue(ticket);
    });

    afterEach(() => {
      createWalkIn.mockRestore();
      getQueueTicket.mockRestore();
      mockBookingRepository.findOne.mockReset();
    });

    it("joins as CONFIRMED (paid at the counter) and returns the ticket", async () => {
      await expect(service.joinQueue(dto, shop)).resolves.toBe(ticket);
      expect(createWalkIn).toHaveBeenCalledWith(dto, shop, BookingStatus.CONFIRMED, undefined, undefined);
      expect(getQueueTicket).toHaveBeenCalledWith("b1");
    });

    it("creates a new place for an unused key", async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce(null);

      await service.joinQueue(dto, shop, "key-1");

      expect(createWalkIn).toHaveBeenCalledWith(dto, shop, BookingStatus.CONFIRMED, undefined, "key-1");
    });

    it("returns the stored place for a repeated request", async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce(stored());

      await service.joinQueue(dto, shop, "key-1");

      expect(createWalkIn).not.toHaveBeenCalled();
      expect(getQueueTicket).toHaveBeenCalledWith("b9");
    });

    it.each([
      ["another service", { service: { id: "service2" } }],
      ["another name", { customer: { firstName: "Per", phoneNumber: null } }],
      ["another phone number", { customer: { firstName: "Kari", phoneNumber: "+47 400 00 000" } }],
    ])("answers 422 when a key is reused for %s", async (_label, overrides) => {
      mockBookingRepository.findOne.mockResolvedValueOnce(stored(overrides));

      await expect(service.joinQueue(dto, shop, "key-1")).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it("answers with the winner when a concurrent request with the same key committed first", async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(stored());
      createWalkIn.mockRejectedValueOnce(uniqueViolation());

      await service.joinQueue(dto, shop, "key-1");

      expect(getQueueTicket).toHaveBeenCalledWith("b9");
    });

    it("rethrows when the winner cannot be found", async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      const error = uniqueViolation();
      createWalkIn.mockRejectedValueOnce(error);

      await expect(service.joinQueue(dto, shop, "key-1")).rejects.toBe(error);
    });

    it.each([
      ["with a key, for other errors", "key-1"],
      ["without a key", undefined],
    ])("rethrows %s", async (_label, key) => {
      mockBookingRepository.findOne.mockResolvedValueOnce(null);
      const error = key ? new Error("boom") : uniqueViolation();
      createWalkIn.mockRejectedValueOnce(error);

      await expect(service.joinQueue(dto, shop, key)).rejects.toBe(error);
    });
  });

  describe("getQueueTicket", () => {
    const booking = (id: string, duration: number) => ({
      id,
      status: BookingStatus.CONFIRMED,
      customer: { firstName: `Kunde ${id}` },
      service: { name: "Klipp", duration },
    });

    afterEach(() => {
      mockBookingRepository.findOne.mockReset();
      mockBookingRepository.find.mockReset();
    });

    it("answers 404 for an unknown id", async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce(null);

      await expect(service.getQueueTicket("missing")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("returns the position and the wait behind everyone ahead", async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce(booking("b2", 30));
      mockBookingRepository.find.mockResolvedValueOnce([booking("b1", 20), booking("b2", 30)]);

      await expect(service.getQueueTicket("b2")).resolves.toEqual({
        id: "b2",
        firstName: "Kunde b2",
        serviceName: "Klipp",
        status: BookingStatus.CONFIRMED,
        position: 2,
        estimatedWaitingTime: 20,
      });
    });

    it("has no position once the booking has left today's queue", async () => {
      mockBookingRepository.findOne.mockResolvedValueOnce({ ...booking("b2", 30), status: BookingStatus.COMPLETED });
      mockBookingRepository.find.mockResolvedValueOnce([booking("b1", 20)]);

      await expect(service.getQueueTicket("b2")).resolves.toMatchObject({
        status: BookingStatus.COMPLETED,
        position: null,
        estimatedWaitingTime: null,
      });
    });
  });
});
