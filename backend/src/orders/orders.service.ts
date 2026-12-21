import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './entities/order.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { BookingStatus } from '../bookings/entities/booking.entity';
import { EmployeesService } from '../employees/employees.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    private readonly employeesService: EmployeesService,
  ) {}

  async createFromBooking(bookingId: string): Promise<Order> {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
      relations: { customer: true, employee: true, service: true },
    });

    if (!booking) {
      throw new NotFoundException(`Fant ikke bestilling #${bookingId}`);
    }

    // Only a booking that is in the queue can be completed; an unpaid, cancelled
    // or already completed booking must not turn into revenue.
    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.CONFIRMED
    ) {
      throw new BadRequestException(
        `Bestilling #${bookingId} kan ikke fullføres fra status "${booking.status}"`,
      );
    }

    // Update booking status to completed
    booking.status = BookingStatus.COMPLETED;
    await this.bookingRepository.save(booking);

    // Create order
    const order = this.orderRepository.create({
      booking,
      completedAt: new Date(),
      totalAmount: booking.totalPrice,
    });

    const savedOrder = await this.orderRepository.save(order);
    return savedOrder;
  }

  async findAll(): Promise<Order[]> {
    const orders: Order[] = await this.orderRepository.find({
      relations: { booking: { customer: true, employee: { user: true }, service: true } },
      order: { completedAt: 'DESC' },
    });
    return orders;
  }

  async findAllByEmployee(userId: string): Promise<Order[]> {
    // First get the employee record using the user ID
    const employee = await this.employeesService.findByUserId(userId);

    const orders: Order[] = await this.orderRepository.find({
      where: {
        booking: {
          employee: {
            id: employee.id,
          },
        },
      },
      relations: { booking: { customer: true, employee: { user: true }, service: true } },
      order: { completedAt: 'DESC' },
    });
    return orders;
  }

  async findOne(id: string): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: { booking: { customer: true, employee: { user: true }, service: true } },
    });

    if (!order) {
      throw new NotFoundException(`Fant ikke ordre #${id}`);
    }

    return order;
  }

  async findOneByEmployee(id: string, userId: string): Promise<Order> {
    // First get the employee record using the user ID
    const employee = await this.employeesService.findByUserId(userId);

    const order = await this.orderRepository.findOne({
      where: {
        id,
        booking: {
          employee: {
            id: employee.id,
          },
        },
      },
      relations: { booking: { customer: true, employee: { user: true }, service: true } },
    });

    if (!order) {
      throw new NotFoundException(`Fant ikke ordre #${id}`);
    }

    return order;
  }
}
