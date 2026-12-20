import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Full schema generated from the entities. Replaces the earlier hand-written
 * migrations, which could not build a database from scratch.
 *
 * Databases created before this baseline (via the old migrations or
 * `synchronize`) already have these tables, so `up` is a no-op there.
 */
export class Baseline1797803077028 implements MigrationInterface {
    name = "Baseline1797803077028";

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (await queryRunner.hasTable("bookings")) {
            return;
        }

        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('customer', 'employee', 'admin')`);
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "firstName" character varying(100) NOT NULL, "lastName" character varying(100) NOT NULL, "email" character varying NOT NULL, "password" character varying NOT NULL, "role" "public"."users_role_enum" NOT NULL DEFAULT 'customer', "phoneNumber" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "shop_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "code" character varying NOT NULL, "shop_name" character varying NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "daily_booking_limit" integer NOT NULL DEFAULT '100', "last_booking_time" TIMESTAMP, "today_booking_count" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_5c89c5bc3f167883d38686b7104" UNIQUE ("code"), CONSTRAINT "PK_4da5dbaa03530c940a8906bff9e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "services" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, "description" text NOT NULL, "duration" integer NOT NULL, "price" numeric(10,2) NOT NULL, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_ba2d347a3168a296416c6c5ccb2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "employees" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "specializations" text array NOT NULL DEFAULT '{}', "availability" jsonb, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, CONSTRAINT "REL_2d83c53c3e553a48dadb9722e3" UNIQUE ("user_id"), CONSTRAINT "PK_b9535a98350d5b26e7eb0c26af4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."bookings_status_enum" AS ENUM('pending', 'confirmed', 'cancelled', 'completed', 'no_show')`);
        await queryRunner.query(`CREATE TABLE "bookings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "startTime" TIMESTAMP NOT NULL, "endTime" TIMESTAMP NOT NULL, "status" "public"."bookings_status_enum" NOT NULL DEFAULT 'pending', "notes" text, "totalPrice" numeric(10,2) NOT NULL, "reminderSent" boolean NOT NULL DEFAULT false, "cancelledAt" TIMESTAMP, "cancellationReason" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "customer_id" uuid NOT NULL, "employee_id" uuid NOT NULL, "service_id" uuid NOT NULL, CONSTRAINT "PK_bee6805982cc1e248e94ce94957" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "completed_at" TIMESTAMP NOT NULL, "total_amount" numeric(10,2) NOT NULL, "notes" text, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "booking_id" uuid NOT NULL, CONSTRAINT "REL_3c0c4b7457b340fb313f89d9ab" UNIQUE ("booking_id"), CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "employee_services" ("employee_id" uuid NOT NULL, "service_id" uuid NOT NULL, CONSTRAINT "PK_673fd236e781ddb746dd590616a" PRIMARY KEY ("employee_id", "service_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_1834a95212d94c86b540273df4" ON "employee_services" ("employee_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_f19f9b60ab07ce81f9affcf797" ON "employee_services" ("service_id") `);
        await queryRunner.query(`ALTER TABLE "employees" ADD CONSTRAINT "FK_2d83c53c3e553a48dadb9722e38" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD CONSTRAINT "FK_8e21b7ae33e7b0673270de4146f" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD CONSTRAINT "FK_eed284d1132173b29a4af74f05f" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD CONSTRAINT "FK_df22e2beaabc33a432b4f65e3c2" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "orders" ADD CONSTRAINT "FK_3c0c4b7457b340fb313f89d9abb" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "employee_services" ADD CONSTRAINT "FK_1834a95212d94c86b540273df4e" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "employee_services" ADD CONSTRAINT "FK_f19f9b60ab07ce81f9affcf7974" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    /**
     * Not reversible. `up` skips databases that already had the schema, so a
     * revert cannot tell which tables it owns and would drop all data.
     * Drop and recreate the database instead.
     */
    public down(): Promise<void> {
        return Promise.reject(
            new Error("The baseline migration cannot be reverted. Drop and recreate the database instead."),
        );
    }
}
