import { MigrationInterface, QueryRunner } from "typeorm";

/** Adds idempotency keys and stored redirect URLs to payments. */
export class AddPaymentIdempotency1797900000000 implements MigrationInterface {
    name = "AddPaymentIdempotency1797900000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "payments" ADD "redirect_url" text`);
        await queryRunner.query(`ALTER TABLE "payments" ADD "idempotency_key" character varying(255)`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_payments_idempotency_key" ON "payments" ("idempotency_key") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."UQ_payments_idempotency_key"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN "idempotency_key"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN "redirect_url"`);
    }
}
