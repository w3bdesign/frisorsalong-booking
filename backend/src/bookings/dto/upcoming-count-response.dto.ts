import { ApiProperty } from "@nestjs/swagger";

export class UpcomingCustomerDto {
  @ApiProperty({ example: "Kari" })
  firstName!: string;

  @ApiProperty({ example: 20, description: "Minutes" })
  estimatedWaitingTime!: number;

  @ApiProperty({ format: "uuid", description: "The employee the customer is waiting for" })
  employeeId!: string;
}

export class StaffOnDutyDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "Ola" })
  firstName!: string;
}

/** Public queue for the customer pages and the TV (first names only). */
export class UpcomingCountResponseDto {
  @ApiProperty()
  count!: number;

  @ApiProperty({ type: [UpcomingCustomerDto] })
  customers!: UpcomingCustomerDto[];

  @ApiProperty({ type: [StaffOnDutyDto], description: "Employees working now" })
  staff!: StaffOnDutyDto[];

  @ApiProperty({ nullable: true, type: Number, example: 15, description: "Minutes a customer joining now would wait; null when nobody is working" })
  estimatedWaitForNewCustomer!: number | null;
}
