import { QueryFailedError } from "typeorm";

/** True when `error` is a Postgres unique violation (23505) of the named constraint. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown; constraint?: unknown };
  return driverError.code === "23505" && driverError.constraint === constraint;
}
