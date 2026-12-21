import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Every timestamp column becomes `timestamptz`, so stored times no longer
 * depend on the server's time zone. Existing values were written by a server
 * running in UTC (Docker and CI both do), so they are read as UTC.
 */
export const TIMESTAMP_COLUMNS: readonly (readonly [table: string, column: string])[] = [
  ["bookings", "startTime"],
  ["bookings", "endTime"],
  ["bookings", "cancelledAt"],
  ["bookings", "createdAt"],
  ["bookings", "updatedAt"],
  ["employees", "createdAt"],
  ["employees", "updatedAt"],
  ["orders", "completed_at"],
  ["orders", "created_at"],
  ["orders", "updated_at"],
  ["payments", "created_at"],
  ["payments", "updated_at"],
  ["services", "createdAt"],
  ["services", "updatedAt"],
  ["shop_codes", "last_booking_time"],
  ["shop_codes", "created_at"],
  ["shop_codes", "updated_at"],
  ["users", "createdAt"],
  ["users", "updatedAt"],
];

export class UseTimestamptz1798000000000 implements MigrationInterface {
  name = "UseTimestamptz1798000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of TIMESTAMP_COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE TIMESTAMP WITH TIME ZONE USING "${column}" AT TIME ZONE 'UTC'`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of TIMESTAMP_COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE TIMESTAMP WITHOUT TIME ZONE USING "${column}" AT TIME ZONE 'UTC'`,
      );
    }
  }
}
