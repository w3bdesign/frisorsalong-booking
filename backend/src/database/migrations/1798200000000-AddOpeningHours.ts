import { MigrationInterface, QueryRunner } from "typeorm";

/** Opening hours, closed days and the last time to join the queue, per shop. */
export class AddOpeningHours1798200000000 implements MigrationInterface {
    name = "AddOpeningHours1798200000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "shop_codes" ADD "opening_hours" jsonb NOT NULL DEFAULT '{"monday":{"open":"09:00","close":"17:00"},"tuesday":{"open":"09:00","close":"17:00"},"wednesday":{"open":"09:00","close":"17:00"},"thursday":{"open":"09:00","close":"17:00"},"friday":{"open":"09:00","close":"17:00"},"saturday":{"open":"10:00","close":"15:00"},"sunday":null}'`);
        await queryRunner.query(`ALTER TABLE "shop_codes" ADD "closed_dates" jsonb NOT NULL DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "shop_codes" ADD "last_join_minutes_before_close" integer NOT NULL DEFAULT 30`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "shop_codes" DROP COLUMN "last_join_minutes_before_close"`);
        await queryRunner.query(`ALTER TABLE "shop_codes" DROP COLUMN "closed_dates"`);
        await queryRunner.query(`ALTER TABLE "shop_codes" DROP COLUMN "opening_hours"`);
    }
}
