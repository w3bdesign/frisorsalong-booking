import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Service } from "./entities/service.entity";

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepository: Repository<Service>
  ) {}

  async findOne(id: string): Promise<Service> {
    const service = await this.serviceRepository.findOne({
      where: { id },
    });

    if (!service) {
      throw new NotFoundException(`Fant ikke tjenesten med ID ${id}`);
    }

    return service;
  }

  /** The services customers can choose; deactivated ones are kept for old bookings but hidden. */
  findAll(): Promise<Service[]> {
    return this.serviceRepository.find({ where: { isActive: true } });
  }

  findByEmployee(employeeId: string): Promise<Service[]> {
    return this.serviceRepository.find({
      where: {
        employees: {
          id: employeeId,
        },
      },
      relations: { employees: true },
    });
  }
}
