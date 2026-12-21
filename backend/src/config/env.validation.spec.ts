import { validateEnv } from "./env.validation";

const valid = {
  DATABASE_URL: "postgresql://frisor@localhost:5432/frisor",
  JWT_SECRET: "x".repeat(32),
};

describe("validateEnv", () => {
  it("accepts a complete development environment", () => {
    expect(validateEnv({ ...valid, PAYMENT_MODE: "online" })).toEqual({ ...valid, PAYMENT_MODE: "online" });
  });

  it("lists every problem at once", () => {
    expect(() => validateEnv({ JWT_SECRET: "short", DATABASE_URL: " ", PAYMENT_MODE: "card" })).toThrow(
      [
        "Invalid environment:",
        "- DATABASE_URL is required",
        "- JWT_SECRET must be at least 32 characters (e.g. `openssl rand -base64 48`)",
        "- PAYMENT_MODE must be one of in_salon, online",
      ].join("\n"),
    );
  });

  it("requires a missing JWT secret too", () => {
    expect(() => validateEnv({ DATABASE_URL: valid.DATABASE_URL })).toThrow("JWT_SECRET");
  });

  it("requires the public https address in production", () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: "production", PUBLIC_APP_URL: "salong.no" })).toThrow(
      "PUBLIC_APP_URL must be the salon's https address in production",
    );
    expect(() => validateEnv({ ...valid, NODE_ENV: "production" })).toThrow("PUBLIC_APP_URL");
    expect(validateEnv({ ...valid, NODE_ENV: "production", PUBLIC_APP_URL: "https://salong.no" })).toBeDefined();
  });

  it("accepts only a whole number of retention days", () => {
    expect(validateEnv({ ...valid, WALKIN_RETENTION_DAYS: "60" })).toBeDefined();
    for (const days of ["0", "-5", "2.5", "tretti"]) {
      expect(() => validateEnv({ ...valid, WALKIN_RETENTION_DAYS: days })).toThrow("WALKIN_RETENTION_DAYS");
    }
  });
});
