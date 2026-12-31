// Entry point for `pnpm admin:reset-mfa <email>`. All logic lives in run-reset-mfa.ts.
import { runResetMfaCli } from './run-reset-mfa';

void runResetMfaCli(process.argv[2]);
