import { parseEncryptionKey } from "../auth/mfa/secret-box";
import { PAYMENT_MODES } from "./payment-mode";

/**
 * Checks the environment once at startup (ConfigModule `validate`), so a
 * missing or weak setting stops the deploy instead of failing on the first
 * request. Messages are for the operator, so they are English.
 */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const text = (key: string): string | undefined => {
    const value = config[key];
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
  };
  const errors: string[] = [];

  if (!text("DATABASE_URL")) errors.push("DATABASE_URL is required");
  if ((text("JWT_SECRET") ?? "").length < 32) {
    errors.push("JWT_SECRET must be at least 32 characters (e.g. `openssl rand -base64 48`)");
  }
  if (!parseEncryptionKey(text("MFA_ENCRYPTION_KEY"))) {
    errors.push("MFA_ENCRYPTION_KEY must be 32 bytes in base64 (e.g. `openssl rand -base64 32`)");
  }
  const mode = text("PAYMENT_MODE");
  if (mode && !(PAYMENT_MODES as readonly string[]).includes(mode)) {
    errors.push(`PAYMENT_MODE must be one of ${PAYMENT_MODES.join(", ")}`);
  }
  const retention = text("WALKIN_RETENTION_DAYS");
  if (retention && !/^[1-9]\d*$/.test(retention)) {
    errors.push("WALKIN_RETENTION_DAYS must be a whole number of days (at least 1)");
  }
  if (config.NODE_ENV === "production" && !/^https:\/\/\S+$/.test(text("PUBLIC_APP_URL") ?? "")) {
    errors.push("PUBLIC_APP_URL must be the salon's https address in production");
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment:\n- ${errors.join("\n- ")}`);
  }
  return config;
}
