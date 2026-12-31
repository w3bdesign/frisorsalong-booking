import { DataSource } from "typeorm";
import { AuditEvent } from "../../audit/audit-event.entity";
import { AuditService } from "../../audit/audit.service";
import { UserMfa } from "../../auth/mfa/user-mfa.entity";
import { User, nextTokenVersion } from "../../users/entities/user.entity";
import { createDataSource } from "../seeds/run-seeds";

/**
 * For a lost phone without recovery codes: removes the user's authenticator
 * app and ends their sessions. Needs access to the server, on purpose. An
 * admin must set MFA up again at the next login. Returns the user's id.
 */
export function resetMfa(dataSource: DataSource, email: string): Promise<string> {
  return dataSource.transaction(async (manager) => {
    const user = await manager.getRepository(User).findOne({ where: { email } });
    if (!user) throw new Error("No user with that email address");
    await manager.getRepository(UserMfa).delete({ userId: user.id });
    await manager.getRepository(User).update(user.id, { tokenVersion: nextTokenVersion });
    // No actor: whoever ran this on the server is not signed in to the app.
    await new AuditService(manager.getRepository(AuditEvent)).record({
      action: "mfa.reset",
      target: { type: "user", id: user.id },
    });
    return user.id;
  });
}

/** CLI entry: exits with 0 on success, 1 on failure. */
export async function runResetMfaCli(email: string | undefined): Promise<void> {
  try {
    if (!email) throw new Error("Usage: pnpm admin:reset-mfa <email>");
    const dataSource = createDataSource();
    await dataSource.initialize();
    try {
      console.log(`MFA reset for user ${await resetMfa(dataSource, email)}`);
    } finally {
      await dataSource.destroy();
    }
    process.exit(0);
  } catch (error: unknown) {
    console.error("MFA reset failed:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
