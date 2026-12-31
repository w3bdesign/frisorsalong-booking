/** Length beats complexity rules (NIST 800-63B). Login accepts any length, so older passwords still work. */
export const MIN_PASSWORD_LENGTH = 15;
/** bcrypt ignores everything after 72 bytes. */
export const MAX_PASSWORD_LENGTH = 72;
