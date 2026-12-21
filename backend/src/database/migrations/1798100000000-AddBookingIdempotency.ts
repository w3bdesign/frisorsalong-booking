import { MigrationInterface, QueryRunner } from "typeorm";

/** Lets a retried queue join (`POST /api/queue` with an Idempotency-Key) return the first booking. */
export class AddBookingIdempotency1798100000000 implements MigrationInterface {
    name = "AddBookingIdempotency1798100000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "bookings" ADD "idempotency_key" character varying(255)`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_bookings_idempotency_key" ON "bookings" ("idempotency_key") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."UQ_bookings_idempotency_key"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "idempotency_key"`);
    }
}
