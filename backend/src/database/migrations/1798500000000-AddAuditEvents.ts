import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * The audit log. The triggers stop the application from rewriting history; the
 * database owner can still remove them. 365 days = AUDIT_RETENTION_DAYS.
 */
export class AddAuditEvents1798500000000 implements MigrationInterface {
    name = "AddAuditEvents1798500000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "audit_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT clock_timestamp(), "actor_id" uuid, "action" character varying(50) NOT NULL, "target_type" character varying(20), "target_id" uuid, "outcome" character varying(10) NOT NULL, "ip" character varying(45), CONSTRAINT "PK_audit_events" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_audit_events_occurred_at" ON "audit_events" ("occurred_at")`);
        await queryRunner.query(`CREATE OR REPLACE FUNCTION "protect_audit_events"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.occurred_at < now() - interval '365 days' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_events is append-only';
END;
$$`);
        await queryRunner.query(`CREATE TRIGGER "audit_events_append_only" BEFORE UPDATE OR DELETE ON "audit_events" FOR EACH ROW EXECUTE FUNCTION "protect_audit_events"()`);
        await queryRunner.query(`CREATE TRIGGER "audit_events_no_truncate" BEFORE TRUNCATE ON "audit_events" FOR EACH STATEMENT EXECUTE FUNCTION "protect_audit_events"()`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "audit_events"`);
        await queryRunner.query(`DROP FUNCTION "protect_audit_events"()`);
    }
}
