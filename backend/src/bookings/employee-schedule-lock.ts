import { EntityManager } from "typeorm";

/**
 * Takes a transaction-scoped Postgres advisory lock on one employee's schedule.
 *
 * Booking creation and rescheduling check availability and then insert; two
 * concurrent requests could both pass the check. Holding this lock makes them
 * run one after the other, and it is released when the transaction ends.
 * (An exclusion constraint is not an option: walk-ins overlap by design.)
 */
export async function lockEmployeeSchedule(
  manager: EntityManager,
  employeeId: string,
): Promise<void> {
  await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
    `employee-schedule:${employeeId}`,
  ]);
}
