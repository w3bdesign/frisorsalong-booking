import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, MoreThan, LessThan, FindOptionsWhere, EntityManager } from 'typeorm';
import { Employee } from './entities/employee.entity';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';

/** An 8-character temporary password from a cryptographically secure source. */
function generateTemporaryPassword(): string {
  return randomBytes(6).toString('base64url');
}
import { User, UserRole } from '../users/entities/user.entity';
import { Booking } from '../bookings/entities/booking.entity';

interface TimeSlot {
  start: string;
  end: string;
}

type DayName = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';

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
  ) {}

  async create(createEmployeeDto: CreateEmployeeDto): Promise<{ employee: Employee; temporaryPassword: string }> {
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
      role: UserRole.EMPLOYEE
    });

    const savedUser = await this.userRepository.save(user);

    // Create employee
    const employee = this.employeeRepository.create({
      user: savedUser,
      specializations: createEmployeeDto.specializations,
      isActive: true,
      availability: {}
    });

    const savedEmployee = await this.employeeRepository.save(employee);
    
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

    // Get day of week (0 = Sunday, 1 = Monday, etc.)
    const dayOfWeek = startTime.getDay();
    const dayNameMap = new Map<number, DayName>([
      [0, 'sunday'],
      [1, 'monday'],
      [2, 'tuesday'],
      [3, 'wednesday'],
      [4, 'thursday'],
      [5, 'friday'],
      [6, 'saturday'],
    ]);
    const dayName = dayNameMap.get(dayOfWeek);

    if (!dayName) {
      return false;
    }

    // Check if employee has availability for this day
    const availabilityMap = new Map<DayName, TimeSlot[] | undefined>(
      Object.entries(employee.availability as Availability) as [DayName, TimeSlot[] | undefined][]
    );
    const dayAvailability = availabilityMap.get(dayName);
    
    if (!dayAvailability || !Array.isArray(dayAvailability) || dayAvailability.length === 0) {
      return false;
    }

    // Check if the booking time falls within any of the available time slots
    const bookingStart = startTime.getHours() * 60 + startTime.getMinutes();
    const bookingEnd = endTime.getHours() * 60 + endTime.getMinutes();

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

  async resetPassword(id: string): Promise<{ temporaryPassword: string }> {
    const employee = await this.findOne(id);
    const temporaryPassword = generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

    await this.userRepository.update(employee.user.id, {
      password: hashedPassword
    });

    return { temporaryPassword };
  }

  async update(id: string, updateEmployeeDto: UpdateEmployeeDto): Promise<Employee> {
    const employee = await this.findOne(id);
    const updated: Employee = Object.assign(employee, updateEmployeeDto);
    const saved: Employee = await this.employeeRepository.save(updated);
    return saved;
  }

  async remove(id: string): Promise<void> {
    const employee = await this.findOne(id);
    employee.isActive = false;
    await this.employeeRepository.save(employee);
  }

  async restore(id: string): Promise<void> {
    const employee = await this.findOne(id);
    employee.isActive = true;
    await this.employeeRepository.save(employee);
  }
}
