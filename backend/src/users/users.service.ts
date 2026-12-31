import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Employee } from "../employees/entities/employee.entity";
import { User, nextTokenVersion } from "./entities/user.entity";

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Employee)
    private readonly employeesRepository: Repository<Employee>,
  ) {}

  async findOne(id: string): Promise<User> {
    const user: User | null = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Fant ikke brukeren med ID ${id}`);
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    const user: User | null = await this.usersRepository.findOne({ where: { email } });
    return user;
  }

  async create(userData: Partial<User>): Promise<User> {
    const user = this.usersRepository.create(userData);
    const saved: User = await this.usersRepository.save(user);
    return saved;
  }

  async update(id: string, userData: Partial<User>): Promise<User> {
    await this.usersRepository.update(id, userData);
    return this.findOne(id);
  }

  /** Stores a password the user chose and ends all sessions signed in with the old password. */
  async setPassword(id: string, passwordHash: string): Promise<User> {
    await this.usersRepository.update(id, {
      password: passwordHash,
      tokenVersion: nextTokenVersion,
      mustChangePassword: false,
    });
    return this.findOne(id);
  }

  /** True for staff whose employee record is inactive; admins and customers have no such record. */
  isDeactivatedEmployee(userId: string): Promise<boolean> {
    return this.employeesRepository.exists({ where: { user: { id: userId }, isActive: false } });
  }
}
