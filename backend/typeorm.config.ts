import { DataSource } from "typeorm";
import { config } from "dotenv";
import { join } from "path";
import { databaseSsl } from "./src/config/database-ssl";

// Load environment variables
config();

export default new DataSource({
  type: "postgres",
  url: process.env.DATABASE_URL,
  entities: [join(__dirname, "src", "**", "*.entity{.ts,.js}")],
  // Hardcoded on purpose: list every migration here in order.
  migrations: [
    join(__dirname, "src", "database", "migrations", "1797803077028-Baseline.ts"),
    join(__dirname, "src", "database", "migrations", "1797803258394-CreatePayments.ts"),
    join(__dirname, "src", "database", "migrations", "1797900000000-AddPaymentIdempotency.ts"),
    join(__dirname, "src", "database", "migrations", "1798000000000-UseTimestamptz.ts"),
    join(__dirname, "src", "database", "migrations", "1798100000000-AddBookingIdempotency.ts"),
    join(__dirname, "src", "database", "migrations", "1798200000000-AddOpeningHours.ts"),
    join(__dirname, "src", "database", "migrations", "1798300000000-AddTokenVersion.ts"),
    join(__dirname, "src", "database", "migrations", "1798400000000-AddStaffMfa.ts"),
    join(__dirname, "src", "database", "migrations", "1798500000000-AddAuditEvents.ts"),
    join(__dirname, "src", "database", "migrations", "1798600000000-AddPrivacyContact.ts"),
  ],
  synchronize: false,
  logging: process.env.NODE_ENV === "development",
  ssl: databaseSsl(process.env.DATABASE_SSL),
});
