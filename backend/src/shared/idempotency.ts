import { BadRequestException } from "@nestjs/common";

/** Printable ASCII, as Stripe and the IETF Idempotency-Key draft use; a UUID fits. */
const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7E]{1,255}$/;

/** Rejects a malformed `Idempotency-Key` header; a missing one is fine. */
export function assertIdempotencyKey(idempotencyKey: string | undefined): void {
  if (idempotencyKey !== undefined && !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    throw new BadRequestException("Idempotency-Key må være 1–255 synlige ASCII-tegn");
  }
}
