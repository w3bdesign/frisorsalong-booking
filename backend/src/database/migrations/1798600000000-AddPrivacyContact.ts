import { MigrationInterface, QueryRunner } from "typeorm";

/** Who customers ask about their personal data, shown on the public privacy page. */
export class AddPrivacyContact1798600000000 implements MigrationInterface {
    name = "AddPrivacyContact1798600000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "shop_codes" ADD "privacy_contact" character varying(200) NOT NULL DEFAULT ''`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "shop_codes" DROP COLUMN "privacy_contact"`);
    }
}
