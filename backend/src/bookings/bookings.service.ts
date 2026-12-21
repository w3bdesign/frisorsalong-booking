import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, MoreThan, In, Between, EntityManager } from "typeorm";
import { Booking, BookingStatus } from "./entities/booking.entity";
import { CreateBookingDto } from "./dto/create-booking.dto";
import { CreateWalkInBookingDto } from "./dto/create-walk-in-booking.dto";
import { UpdateBookingDto } from "./dto/update-booking.dto";
import {
  UpcomingCountResponseDto,
  UpcomingCustomerDto,
} from "./dto/upcoming-count-response.dto";
import { EmployeesService } from "../employees/employees.service";
import { ServicesService } from "../services/services.service";
import { ShopCode } from "../shops/entities/shop-code.entity";
import { UsersService } from "../users/users.service";
import { User, UserRole } from "../users/entities/user.entity";
import { lockEmployeeSchedule } from "./employee-schedule-lock";
import { randomBytes, randomUUID } from "node:crypto";

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    private readonly usersService: UsersService,
    private readonly employeesService: EmployeesService,
    private readonly servicesService: ServicesService,
  ) {}

  /**
   * Creates a walk-in booking with the least busy active employee. The price is
   * always taken from the service, never from the client. Walk-ins paid at the
   * counter start as PENDING; the online payment flow passes AWAITING_PAYMENT.
   *
   * The temporary customer and the booking are written in one transaction:
   * `manager` joins the caller's (the payment flow adds its payment to it),
   * otherwise a new one is started.
   */
  async createWalkIn(
    createWalkInBookingDto: CreateWalkInBookingDto,
    shop: ShopCode,
    status: BookingStatus = BookingStatus.PENDING,
    manager?: EntityManager,
  ): Promise<Booking> {
    if (!manager) {
      return this.bookingRepository.manager.transaction((transaction) =>
        this.createWalkIn(createWalkInBookingDto, shop, status, transaction),
      );
    }

    const { serviceId, firstName, phoneNumber } = createWalkInBookingDto;

    // Verify service exists (findOne throws NotFoundException if not found)
    const service = await this.servicesService.findOne(serviceId);

    // Get all employees and filter active ones
    const allEmployees = await this.employeesService.findAll();
    const activeEmployees = allEmployees.filter((emp) => emp.isActive);

    if (activeEmployees.length === 0) {
      throw new BadRequestException("Ingen ansatte er tilgjengelige");
    }

    // Find the employee with the least pending bookings
    const employeeBookings = await Promise.all(
      activeEmployees.map(async (emp) => ({
        employee: emp,
        bookingCount: await this.countActiveToday(emp.id),
      })),
    );

    const sortedEmployeeBookings = [...employeeBookings].sort(
      (a, b) => a.bookingCount - b.bookingCount,
    );
    const selectedEmployee = sortedEmployeeBookings[0].employee;

    // Create temporary customer for walk-in
    const users = manager.getRepository(User);
    const customer = await users.save(
      users.create({
        firstName,
        lastName: "(drop-in)",
        // Unique per walk-in: concurrent payments in the same millisecond must not collide.
        email: `walkin_${randomUUID()}@temp.com`,
        // Walk-ins never log in; an unguessable random password keeps the account closed.
        password: randomBytes(24).toString("base64url"),
        phoneNumber,
        role: UserRole.CUSTOMER,
      }),
    );

    // Calculate start and end times
    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + service.duration * 60000);

    // Create and save the booking
    const bookings = manager.getRepository(Booking);
    const saved: Booking = await bookings.save(
      bookings.create({
        customer,
        employee: selectedEmployee,
        service,
        startTime: startDate,
        endTime: endDate,
        notes: `Drop-in fra ${shop.shopName}`,
        totalPrice: service.price,
        status,
      }),
    );
    return saved;
  }

  /** Today's bookings that are still in the queue, used to spread walk-ins across employees. */
  private countActiveToday(employeeId: string): Promise<number> {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    return this.bookingRepository.count({
      where: {
        employee: { id: employeeId },
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        startTime: Between(startOfDay, endOfDay),
      },
    });
  }

  async create(createBookingDto: CreateBookingDto): Promise<Booking> {
    const { customerId, employeeId, serviceId, startTime, notes } =
      createBookingDto;

    // Verify customer exists (findOne throws NotFoundException if not found)
    const customer = await this.usersService.findOne(customerId);

    // Verify employee exists (findOne throws NotFoundException if not found)
    const employee = await this.employeesService.findOne(employeeId);

    // Verify service exists (findOne throws NotFoundException if not found)
    const service = await this.servicesService.findOne(serviceId);

    // Calculate end time based on service duration
    const startDate = new Date(startTime);
    const endDate = new Date(startDate.getTime() + service.duration * 60000);

    // Check availability and insert while holding the employee's schedule
    // lock, so two concurrent requests cannot both take the same slot.
    return this.bookingRepository.manager.transaction(async (manager) => {
      await lockEmployeeSchedule(manager, employeeId);

      const isAvailable = await this.employeesService.isAvailable(
        employeeId,
        startDate,
        endDate,
        undefined,
        manager,
      );

      if (!isAvailable) {
        throw new BadRequestException("Den ansatte er ikke ledig på dette tidspunktet");
      }

      const bookings = manager.getRepository(Booking);
      const saved: Booking = await bookings.save(
        bookings.create({
          customer,
          employee,
          service,
          startTime: startDate,
          endTime: endDate,
          notes,
          totalPrice: service.price,
          status: BookingStatus.PENDING,
        }),
      );
      return saved;
    });
  }

  async findOne(id: string): Promise<Booking> {
    const booking: Booking | null = await this.bookingRepository.findOne({
      where: { id },
      relations: { customer: true, employee: { user: true }, service: true },
    });

    if (!booking) {
      throw new NotFoundException(`Fant ikke bestillingen med ID ${id}`);
    }

    return booking;
  }

  async update(
    id: string,
    updateBookingDto: UpdateBookingDto,
  ): Promise<Booking> {
    const booking = await this.findOne(id);

    // Apply only the editable fields; startTime is handled below.
    const { status, notes, cancellationReason } = updateBookingDto;
    if (status !== undefined) booking.status = status;
    if (notes !== undefined) booking.notes = notes;
    if (cancellationReason !== undefined) booking.cancellationReason = cancellationReason;

    if (!updateBookingDto.startTime) {
      const saved: Booking = await this.bookingRepository.save(booking);
      return saved;
    }

    // Moving the booking: recalculate the end time and re-check availability
    // under the employee's schedule lock, as in create().
    const startDate = new Date(updateBookingDto.startTime);
    const service = await this.servicesService.findOne(booking.service.id);
    const endDate = new Date(startDate.getTime() + service.duration * 60000);

    return this.bookingRepository.manager.transaction(async (manager) => {
      await lockEmployeeSchedule(manager, booking.employee.id);

      const isAvailable = await this.employeesService.isAvailable(
        booking.employee.id,
        startDate,
        endDate,
        id, // Exclude current booking from availability check
        manager,
      );

      if (!isAvailable) {
        throw new BadRequestException("Den ansatte er ikke ledig på dette tidspunktet");
      }

      booking.startTime = startDate;
      booking.endTime = endDate;
      const saved: Booking = await manager.getRepository(Booking).save(booking);
      return saved;
    });
  }

  async cancel(id: string, reason: string): Promise<Booking> {
    const booking = await this.findOne(id);

    booking.status = BookingStatus.CANCELLED;
    booking.cancelledAt = new Date();
    booking.cancellationReason = reason;

    return this.bookingRepository.save(booking);
  }

  async findByCustomer(customerId: string): Promise<Booking[]> {
    const bookings: Booking[] = await this.bookingRepository.find({
      where: { customer: { id: customerId } },
      relations: { customer: true, employee: { user: true }, service: true },
      order: { startTime: "DESC" },
    });
    return bookings;
  }

  async findByEmployee(employeeId: string): Promise<Booking[]> {
    const bookings: Booking[] = await this.bookingRepository.find({
      where: { employee: { id: employeeId } },
      relations: { customer: true, employee: { user: true }, service: true },
      order: { startTime: "DESC" },
    });
    return bookings;
  }

  async findUpcoming(): Promise<Booking[]> {
    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );
    this.logger.debug(`Finding bookings from ${startOfDay.toISOString()}`);

    const bookings: Booking[] = await this.bookingRepository.find({
      where: {
        startTime: MoreThan(startOfDay),
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
      },
      relations: { customer: true, employee: { user: true }, service: true },
      order: { startTime: "ASC" },
    });

    this.logger.debug(`Found ${bookings.length} bookings`);
    if (bookings.length === 0) {
      this.logger.debug(
        "No bookings found. Checking all bookings for debugging...",
      );
      const allBookings: Booking[] = await this.bookingRepository.find({
        relations: { customer: true, employee: { user: true }, service: true },
      });
      this.logger.debug(`Total bookings in database: ${allBookings.length}`);
      this.logger.debug("Sample booking dates:");
      allBookings.slice(0, 3).forEach((booking: Booking) => {
        this.logger.debug(
          `Booking ${booking.id}: startTime=${booking.startTime.toISOString()}, status=${booking.status}`,
        );
      });
    }

    return bookings;
  }

  async getUpcomingCount(): Promise<UpcomingCountResponseDto> {
    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    const bookings: Booking[] = await this.bookingRepository.find({
      where: {
        startTime: Between(startOfDay, endOfDay),
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
      },
      relations: { customer: true, service: true },
      order: { startTime: "ASC" },
    });

    const customers: UpcomingCustomerDto[] = bookings.map(
      (booking: Booking, index: number) => {
        // Calculate waiting time based on previous bookings' service durations
        const waitingTime: number = bookings
          .slice(0, index)
          .reduce(
            (total: number, prev: Booking) => total + prev.service.duration,
            0,
          );

        return {
          firstName: booking.customer.firstName,
          estimatedWaitingTime: waitingTime,
        };
      },
    );

    return {
      count: bookings.length,
      customers,
    };
  }
}
