import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { User } from "./entities/user.entity";

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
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
}
