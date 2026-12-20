export type DatabaseSslOption = false | { rejectUnauthorized: boolean };

/**
 * TLS settings for the Postgres connection. Hosted databases require TLS, so it
 * stays on unless DATABASE_SSL is explicitly "false" (local or Docker Postgres).
 */
export function databaseSsl(value: string | undefined): DatabaseSslOption {
  return value === "false" ? false : { rejectUnauthorized: false };
}
