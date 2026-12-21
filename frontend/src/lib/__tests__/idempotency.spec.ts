import { describe, expect, it } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { createAttemptKeys, isRetryable, newIdempotencyKey } from '../idempotency'

const httpError = (status: number) =>
  new AxiosError('failed', 'ERR', undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: {},
  })

describe('newIdempotencyKey', () => {
  it('makes 32-character hex keys that differ', () => {
    expect(newIdempotencyKey()).toMatch(/^[0-9a-f]{32}$/)
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey())
  })
})

describe('isRetryable', () => {
  it('retries network failures and server errors only', () => {
    expect(isRetryable(new AxiosError('offline'))).toBe(true)
    expect(isRetryable(httpError(503))).toBe(true)
    expect(isRetryable(httpError(400))).toBe(false)
    expect(isRetryable(new Error('not axios'))).toBe(false)
  })
})

describe('createAttemptKeys', () => {
  it('keeps the key for a retry of the same details after a retryable error', () => {
    const keys = createAttemptKeys()
    const first = keys.keyFor({ name: 'Kari' })
    keys.settle(httpError(502))
    expect(keys.keyFor({ name: 'Kari' })).toBe(first)
  })

  it('uses a new key after success, a client error, or new details', () => {
    const keys = createAttemptKeys()
    const first = keys.keyFor({ name: 'Kari' })
    expect(keys.keyFor({ name: 'Ola' })).not.toBe(first)

    const second = keys.keyFor({ name: 'Ola' })
    keys.settle()
    expect(keys.keyFor({ name: 'Ola' })).not.toBe(second)

    const third = keys.keyFor({ name: 'Ola' })
    keys.settle(httpError(422))
    expect(keys.keyFor({ name: 'Ola' })).not.toBe(third)
  })
})
