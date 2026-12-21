import { isAxiosError } from 'axios'

/**
 * A new Idempotency-Key. Uses getRandomValues because randomUUID is missing on
 * plain-http pages (e.g. a salon tablet opening the app by LAN address).
 */
export function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** A request worth retrying with the same key: no answer, or a server error. */
export const isRetryable = (err: unknown): boolean =>
  isAxiosError(err) && (!err.response || err.response.status >= 500)

/**
 * Idempotency keys for one kind of request. The same details get the same key
 * only while retrying after a network or server error, so the server cannot
 * create the thing twice; new details or a finished attempt get a new key.
 */
export function createAttemptKeys() {
  let attempt: { key: string; details: string } | null = null
  return {
    keyFor(details: unknown): string {
      const serialized = JSON.stringify(details)
      if (attempt?.details !== serialized) attempt = { key: newIdempotencyKey(), details: serialized }
      return attempt.key
    },
    /** Call when the request finished; a retryable error keeps the key for the retry. */
    settle(err?: unknown): void {
      if (!isRetryable(err)) attempt = null
    },
  }
}
