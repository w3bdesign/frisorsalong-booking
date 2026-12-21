import { MigrationInterface, QueryRunner } from "typeorm";

/** Adds the payments table and the `awaiting_payment` booking status. */
export class CreatePayments1797803258394 implements MigrationInterface {
    name = "CreatePayments1797803258394";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."payments_status_enum" AS ENUM('pending', 'authorized', 'captured', 'failed', 'cancelled', 'refunded')`);
        await queryRunner.query(`CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "provider" character varying(50) NOT NULL, "provider_reference" character varying(255), "amount" numeric(10,2) NOT NULL, "currency" character(3) NOT NULL DEFAULT 'NOK', "status" "public"."payments_status_enum" NOT NULL DEFAULT 'pending', "failure_reason" text, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "booking_id" uuid NOT NULL, CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_de9cb5e46ac2a317daf1e201d2" ON "payments" ("provider_reference") `);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_e86edf76dc2424f123b9023a2b2" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);

        // Databases built from the entities store booking status as an enum; older
        // ones use varchar, which already accepts the new value.
        const [{ exists }] = (await queryRunner.query(
            `SELECT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'bookings_status_enum') AS "exists"`,
        )) as [{ exists: boolean }];
        if (exists) {
            await queryRunner.query(`ALTER TYPE "public"."bookings_status_enum" ADD VALUE IF NOT EXISTS 'awaiting_payment' BEFORE 'pending'`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Postgres cannot drop a single enum value; 'awaiting_payment' is left in place.
        await queryRunner.query(`UPDATE "bookings" SET "status" = 'cancelled' WHERE "status" = 'awaiting_payment'`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_e86edf76dc2424f123b9023a2b2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_de9cb5e46ac2a317daf1e201d2"`);
        await queryRunner.query(`DROP TABLE "payments"`);
        await queryRunner.query(`DROP TYPE "public"."payments_status_enum"`);
    }
}
