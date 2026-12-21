import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, MoreThan, In, Between, EntityManager } from "typeorm";
import { BOOKING_IDEMPOTENCY_KEY_INDEX, Booking, BookingStatus } from "./entities/booking.entity";
import { JoinQueueDto } from "./dto/join-queue.dto";
import { QueueTicketDto } from "./dto/queue-ticket.dto";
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
import { ShopsService } from "../shops/shops.service";
import { isUniqueViolation } from "../shared/database-errors";
import { UsersService } from "../users/users.service";
import { User, UserRole } from "../users/entities/user.entity";
import { lockEmployeeSchedule } from "./employee-schedule-lock";
import { startOfNextOsloDay, startOfOsloDay } from "../config/time";
import { randomBytes, randomUUID } from "node:crypto";

@Injectable()
export class BookingsService {

  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    private readonly usersService: UsersService,
    private readonly employeesService: EmployeesService,
    private readonly servicesService: ServicesService,
    private readonly shopsService: ShopsService,
  ) {}

  /**
   * Creates a walk-in booking with the least busy active employee. The price is
   * always taken from the service, never from the client. Staff walk-ins start
   * as PENDING, queue joins (pay at the counter) as CONFIRMED, and the online
   * payment flow passes AWAITING_PAYMENT. Every walk-in takes one of the shop's
   * daily slots (`ShopsService.consumeDailySlot`).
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
    idempotencyKey?: string,
  ): Promise<Booking> {
    if (!manager) {
      return this.bookingRepository.manager.transaction((transaction) =>
        this.createWalkIn(createWalkInBookingDto, shop, status, transaction, idempotencyKey),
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

    // Counts against today's limit in this transaction: a failed walk-in gives the slot back.
    await this.shopsService.consumeDailySlot(shop.id, manager);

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
        idempotencyKey: idempotencyKey ?? null,
      }),
    );
    return saved;
  }

  /** Today's bookings that are still in the queue, used to spread walk-ins across employees. */
  private countActiveToday(employeeId: string): Promise<number> {
    const now = new Date();
    const startOfDay = startOfOsloDay(now);
    const endOfDay = startOfNextOsloDay(now);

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

  findUpcoming(): Promise<Booking[]> {
    return this.bookingRepository.find({
      where: {
        startTime: MoreThan(startOfOsloDay()),
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
      },
      relations: { customer: true, employee: { user: true }, service: true },
      order: { startTime: "ASC" },
    });
  }

  async getUpcomingCount(): Promise<UpcomingCountResponseDto> {
    const queue = await this.todaysQueue();
    const waits = this.waitingTimes(queue);
    const customers: UpcomingCustomerDto[] = queue.map((booking, index) => ({
      firstName: booking.customer.firstName,
      estimatedWaitingTime: waits[index],
    }));
    return { count: queue.length, customers };
  }

  /**
   * Joins the queue without paying online (customers pay at the counter). With
   * an `idempotencyKey`, a retry (a timeout, a double click) returns the place
   * the first request got instead of a second one.
   */
  async joinQueue(
    dto: JoinQueueDto,
    shop: ShopCode,
    idempotencyKey?: string,
  ): Promise<QueueTicketDto> {
    if (idempotencyKey) {
      const existing = await this.findByIdempotencyKey(idempotencyKey);
      if (existing) return this.replayJoin(existing, dto);
    }
    // After the replay: a retry of a join that succeeded before closing still gets its ticket.
    this.shopsService.assertAcceptsWalkIns(shop);

    let booking: Booking;
    try {
      booking = await this.createWalkIn(dto, shop, BookingStatus.CONFIRMED, undefined, idempotencyKey);
    } catch (error) {
      // A concurrent request with the same key committed first; this one was rolled back.
      if (idempotencyKey && isUniqueViolation(error, BOOKING_IDEMPOTENCY_KEY_INDEX)) {
        const winner = await this.findByIdempotencyKey(idempotencyKey);
        if (winner) return this.replayJoin(winner, dto);
      }
      throw error;
    }
    return this.getQueueTicket(booking.id);
  }

  /** A customer's current place in today's queue (polled by the confirmation page). */
  async getQueueTicket(id: string): Promise<QueueTicketDto> {
    const booking = await this.bookingRepository.findOne({
      where: { id },
      relations: { customer: true, service: true },
    });
    if (!booking) {
      throw new NotFoundException("Fant ikke plassen i køen");
    }

    const queue = await this.todaysQueue();
    const index = queue.findIndex((queued) => queued.id === id);
    const inQueue = index >= 0;
    return {
      id: booking.id,
      firstName: booking.customer.firstName,
      serviceName: booking.service.name,
      status: booking.status,
      position: inQueue ? index + 1 : null,
      estimatedWaitingTime: inQueue ? this.waitingTimes(queue)[index] : null,
    };
  }

  /** Today's (Oslo) bookings that are still waiting or in the chair, in queue order. */
  private todaysQueue(): Promise<Booking[]> {
    const now = new Date();
    return this.bookingRepository.find({
      where: {
        startTime: Between(startOfOsloDay(now), startOfNextOsloDay(now)),
        status: In([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
      },
      relations: { customer: true, service: true },
      order: { startTime: "ASC" },
    });
  }

  /** Minutes each booking waits: the service time of everyone ahead of it. */
  private waitingTimes(queue: Booking[]): number[] {
    let total = 0;
    return queue.map((booking) => {
      const wait = total;
      total += booking.service.duration;
      return wait;
    });
  }

  private findByIdempotencyKey(idempotencyKey: string): Promise<Booking | null> {
    return this.bookingRepository.findOne({
      where: { idempotencyKey },
      relations: { customer: true, service: true },
    });
  }

  /** Answers a repeated join with the stored place, if it really is the same request. */
  private replayJoin(booking: Booking, dto: JoinQueueDto): Promise<QueueTicketDto> {
    const sameRequest =
      booking.service.id === dto.serviceId &&
      booking.customer.firstName === dto.firstName &&
      (booking.customer.phoneNumber ?? null) === (dto.phoneNumber ?? null);
    if (!sameRequest) {
      throw new UnprocessableEntityException("Idempotency-Key er allerede brukt for en annen plass i køen");
    }
    return this.getQueueTicket(booking.id);
  }
}
