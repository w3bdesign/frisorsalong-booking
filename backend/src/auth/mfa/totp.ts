import { createHmac, timingSafeEqual } from "node:crypto";

/** Time-based one-time passwords (RFC 6238) with the settings every authenticator app supports. */
const STEP_SECONDS = 30;
const DIGITS = 6;
/** Accept the previous and next code too: phone clocks drift, and typing takes time. */
const DRIFT_STEPS = [-1, 0, 1];
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function toBase32(bytes: Buffer): string {
  const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, "0")).join("");
  return (bits.match(/.{1,5}/g) ?? [])
    .map((chunk) => BASE32_ALPHABET.charAt(Number.parseInt(chunk.padEnd(5, "0"), 2)))
    .join("");
}

export function stepAt(time: Date): number {
  return Math.floor(time.getTime() / 1000 / STEP_SECONDS);
}

export function codeForStep(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(value).padStart(DIGITS, "0");
}

/**
 * The time step a six-digit code belongs to, or undefined when it is wrong.
 * Steps up to `lastUsedStep` are refused, so a code works only once.
 */
export function matchStep(
  secret: Buffer,
  code: string,
  now: Date,
  lastUsedStep: number | null,
): number | undefined {
  return DRIFT_STEPS.map((drift) => stepAt(now) + drift).find(
    (step) =>
      (lastUsedStep === null || step > lastUsedStep) &&
      timingSafeEqual(Buffer.from(codeForStep(secret, step)), Buffer.from(code)),
  );
}

/** The link an authenticator app reads from the QR code. */
export function otpauthUrl(secret: Buffer, account: string, issuer: string): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${toBase32(secret)}&issuer=${encodeURIComponent(issuer)}`;
}
