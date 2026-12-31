import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
export const KEY_BYTES = 32;

/** The 32 bytes behind MFA_ENCRYPTION_KEY, or undefined when the value is not 32 bytes of base64. */
export function parseEncryptionKey(value: string | undefined): Buffer | undefined {
  const key = Buffer.from(value ?? "", "base64");
  return key.length === KEY_BYTES ? key : undefined;
}

/**
 * Encrypts a secret for storage. `owner` is authenticated with it, so a value
 * copied to another user's row does not decrypt.
 */
export function seal(key: Buffer, plain: Buffer, owner: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(owner));
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

/** Decrypts a value from `seal`; throws when the key, the owner or the value is wrong. */
export function open(key: Buffer, sealed: string, owner: string): Buffer {
  const bytes = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv(ALGORITHM, key, bytes.subarray(0, IV_BYTES), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
}
