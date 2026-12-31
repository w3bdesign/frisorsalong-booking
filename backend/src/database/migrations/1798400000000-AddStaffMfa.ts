import { MigrationInterface, QueryRunner } from "typeorm";

/** Authenticator-app login, and temporary passwords that must be replaced. */
export class AddStaffMfa1798400000000 implements MigrationInterface {
    name = "AddStaffMfa1798400000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "must_change_password" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`CREATE TABLE "user_mfa" ("user_id" uuid NOT NULL, "secret" text NOT NULL, "enabled_at" TIMESTAMP WITH TIME ZONE, "last_used_step" integer, "recovery_codes" text array NOT NULL DEFAULT '{}', "failed_attempts" integer NOT NULL DEFAULT 0, "locked_until" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_user_mfa" PRIMARY KEY ("user_id"), CONSTRAINT "FK_user_mfa_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "user_mfa"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "must_change_password"`);
    }
}
