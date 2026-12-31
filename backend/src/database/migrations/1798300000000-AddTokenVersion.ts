import { MigrationInterface, QueryRunner } from "typeorm";

/** Lets a password change end the user's earlier sessions. */
export class AddTokenVersion1798300000000 implements MigrationInterface {
    name = "AddTokenVersion1798300000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "token_version" integer NOT NULL DEFAULT 0`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "token_version"`);
    }
}
