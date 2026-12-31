import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, MoreThan, LessThan, FindOptionsWhere, EntityManager } from 'typeorm';
import { AuditAction } from '../audit/audit-event.entity';
import { AuditService } from '../audit/audit.service';
import { Employee } from './entities/employee.entity';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';

/** A 16-character temporary password from a cryptographically secure source. */
function generateTemporaryPassword(): string {
  return randomBytes(12).toString('base64url');
}
import { User, UserRole, nextTokenVersion } from '../users/entities/user.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { DayName, osloWeekdayAndMinutes } from '../config/time';

interface TimeSlot {
  start: string;
  end: string;
}


const accessAction = (isActive: boolean): AuditAction => (isActive ? 'employee.restore' : 'employee.deactivate');

type Availability = Record<DayName, TimeSlot[] | undefined>;

@Injectable()
export class EmployeesService {
  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    private readonly audit: AuditService,
  ) {}

  async create(createEmployeeDto: CreateEmployeeDto, actorId: string): Promise<{ employee: Employee; temporaryPassword: string }> {
    // Check if email already exists
    const existingUser = await this.userRepository.findOne({
      where: { email: createEmployeeDto.email }
    });

    if (existingUser) {
      throw new ConflictException('E-postadressen er allerede i bruk');
    }

    const temporaryPassword = generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

    // Create user
    const user = this.userRepository.create({
      email: createEmployeeDto.email,
      firstName: createEmployeeDto.firstName,
      lastName: createEmployeeDto.lastName,
      password: hashedPassword,
      role: UserRole.EMPLOYEE,
      mustChangePassword: true,
    });

    const savedEmployee = await this.employeeRepository.manager.transaction(async (manager) => {
      const savedUser = await manager.getRepository(User).save(user);

      // Create employee
      const employee = this.employeeRepository.create({
        user: savedUser,
        specializations: createEmployeeDto.specializations,
        isActive: true,
        availability: {}
      });
      const saved: Employee = await manager.getRepository(Employee).save(employee);
      await this.audit.record(
        { action: 'employee.create', actorId, target: { type: 'employee', id: saved.id } },
        manager,
      );
      return saved;
    });

    return {
      employee: savedEmployee,
      temporaryPassword
    };
  }

  async findAll(): Promise<Employee[]> {
    const employees: Employee[] = await this.employeeRepository.find({
      relations: { user: true, services: true },
      where: { isActive: true },
    });
    return employees;
  }

  async findOne(id: string): Promise<Employee> {
    const employee = await this.employeeRepository.findOne({
      where: { id },
      relations: { user: true, services: true },
    });

    if (!employee) {
      throw new NotFoundException(`Fant ikke ansatt #${id}`);
    }

    return employee;
  }

  async findByUserId(userId: string): Promise<Employee> {
    const employee = await this.employeeRepository.findOne({
      where: { user: { id: userId } },
      relations: { user: true, services: true },
    });

    if (!employee) {
      throw new NotFoundException(`Fant ingen ansatt med bruker-ID ${userId}`);
    }

    return employee;
  }

  async isAvailable(
    employeeId: string,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string,
    /** Run the overlap query in the caller's transaction (see lockEmployeeSchedule). */
    manager?: EntityManager,
  ): Promise<boolean> {
    const employee = await this.findOne(employeeId);
    
    // Check if the employee is active
    if (!employee.isActive) {
      return false;
    }

    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      return false;
    }

    // Weekday and time of day in Oslo, not in the server's time zone.
    const start = osloWeekdayAndMinutes(startTime);

    // Check if employee has availability for this day
    const availabilityMap = new Map<DayName, TimeSlot[] | undefined>(
      Object.entries(employee.availability as Availability) as [DayName, TimeSlot[] | undefined][]
    );
    const dayAvailability = availabilityMap.get(start.weekday);
    
    if (!dayAvailability || !Array.isArray(dayAvailability) || dayAvailability.length === 0) {
      return false;
    }

    // Check if the booking time falls within any of the available time slots
    const bookingStart = start.minutes;
    const bookingEnd = osloWeekdayAndMinutes(endTime).minutes;

    const isWithinAvailability = dayAvailability.some((slot: TimeSlot) => {
      if (typeof slot.start !== 'string' || typeof slot.end !== 'string') {
        return false;
      }

      const [startHour, startMinute] = slot.start.split(':').map(Number);
      const [endHour, endMinute] = slot.end.split(':').map(Number);

      if (Number.isNaN(startHour) || Number.isNaN(startMinute) || Number.isNaN(endHour) || Number.isNaN(endMinute)) {
        return false;
      }

      const slotStart = startHour * 60 + startMinute;
      const slotEnd = endHour * 60 + endMinute;

      return bookingStart >= slotStart && bookingEnd <= slotEnd;
    });

    if (!isWithinAvailability) {
      return false;
    }

    // Check for overlapping bookings
    const whereCondition: FindOptionsWhere<Booking> = {
      employee: { id: employeeId },
      startTime: Not(MoreThan(endTime)),
      endTime: Not(LessThan(startTime)),
    };

    // Exclude the current booking if an ID is provided
    if (excludeBookingId) {
      whereCondition.id = Not(excludeBookingId);
    }

    const bookings = manager ? manager.getRepository(Booking) : this.bookingRepository;
    const overlappingBookings = await bookings.count({
      where: whereCondition,
    });

    return overlappingBookings === 0;
  }

  async resetPassword(id: string, actorId: string): Promise<{ temporaryPassword: string }> {
    const employee = await this.findOne(id);
    const temporaryPassword = generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

    await this.userRepository.manager.transaction(async (manager) => {
      await manager.getRepository(User).update(employee.user.id, {
        password: hashedPassword,
        tokenVersion: nextTokenVersion,
        mustChangePassword: true,
      });
      await this.audit.record(
        { action: 'password.reset', actorId, target: { type: 'user', id: employee.user.id } },
        manager,
      );
    });

    return { temporaryPassword };
  }

  async update(id: string, updateEmployeeDto: UpdateEmployeeDto, actorId: string): Promise<Employee> {
    const employee = await this.findOne(id);
    const wasActive = employee.isActive;
    const updated: Employee = Object.assign(employee, updateEmployeeDto);
    const actions: AuditAction[] = ['employee.update'];
    // Losing or regaining access gets its own event, however it was done.
    if (updated.isActive !== wasActive) actions.push(accessAction(updated.isActive));
    return this.saveWithAudit(updated, actions, actorId);
  }

  async remove(id: string, actorId: string): Promise<void> {
    await this.setActive(id, false, actorId);
  }

  async restore(id: string, actorId: string): Promise<void> {
    await this.setActive(id, true, actorId);
  }

  private async setActive(id: string, isActive: boolean, actorId: string): Promise<void> {
    const employee = await this.findOne(id);
    employee.isActive = isActive;
    await this.saveWithAudit(employee, [accessAction(isActive)], actorId);
  }

  private saveWithAudit(employee: Employee, actions: AuditAction[], actorId: string): Promise<Employee> {
    return this.employeeRepository.manager.transaction(async (manager) => {
      const saved: Employee = await manager.getRepository(Employee).save(employee);
      for (const action of actions) {
        await this.audit.record({ action, actorId, target: { type: 'employee', id: employee.id } }, manager);
      }
      return saved;
    });
  }
}
