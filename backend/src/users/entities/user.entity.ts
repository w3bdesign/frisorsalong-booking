import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
  BeforeUpdate,
} from "typeorm";
import { Exclude } from "class-transformer";
import * as bcrypt from "bcrypt";

const BCRYPT_HASH = /^\$2[abxy]\$\d{2}\$[./A-Za-z0-9]{53}$/;

/** Update expression that ends every session issued so far (see `User.tokenVersion`). */
export const nextTokenVersion = (): string => '"token_version" + 1';

export enum UserRole {
  CUSTOMER = "customer",
  EMPLOYEE = "employee",
  ADMIN = "admin",
}

@Entity("users")
export class User {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ length: 100 })
  firstName!: string;

  @Column({ length: 100 })
  lastName!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  @Exclude()
  password!: string;

  @Column({
    type: "enum",
    enum: UserRole,
    default: UserRole.CUSTOMER,
  })
  role!: UserRole;

  @Column({ type: "varchar", nullable: true })
  phoneNumber!: string | null;

  /** Copied into each JWT; a token with another version is refused. Raised when the password changes. */
  @Column({ name: "token_version", type: "integer", default: 0 })
  @Exclude()
  tokenVersion!: number;

  /** Set while the password is a temporary one that an admin has seen. */
  @Column({ name: "must_change_password", type: "boolean", default: false })
  mustChangePassword!: boolean;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;

  @BeforeInsert()
  @BeforeUpdate()
  async hashPassword(): Promise<void> {
    // Hash plain-text passwords only. A value that is already a bcrypt hash
    // (pre-hashed by a seed, or loaded from the database and saved again)
    // must not be hashed a second time, or the user can no longer log in.
    if (this.password && !BCRYPT_HASH.test(this.password)) {
      const salt = await bcrypt.genSalt();
      this.password = await bcrypt.hash(this.password, salt);
    }
  }

  async validatePassword(password: string): Promise<boolean> {
    const isMatch: boolean = await bcrypt.compare(password, this.password);
    return isMatch;
  }
}
