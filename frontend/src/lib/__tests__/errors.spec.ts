import { describe, it, expect } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { extractErrorMessage, FORBIDDEN_MESSAGE, SESSION_EXPIRED_MESSAGE } from '../errors'

const FALLBACK = 'Noe gikk galt'

const axiosError = (status: number, data: unknown = {}) =>
  new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    data,
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

describe('extractErrorMessage', () => {
  it('maps 401 to the session-expired message', () => {
    expect(extractErrorMessage(axiosError(401, { message: 'Unauthorized' }), FALLBACK)).toBe(
      SESSION_EXPIRED_MESSAGE,
    )
  })

  it('maps 403 to the forbidden message', () => {
    expect(extractErrorMessage(axiosError(403), FALLBACK)).toBe(FORBIDDEN_MESSAGE)
  })

  it('prefers the backend message', () => {
    expect(extractErrorMessage(axiosError(400, { message: 'Ugyldig tidspunkt' }), FALLBACK)).toBe(
      'Ugyldig tidspunkt',
    )
  })

  it('joins validation message arrays', () => {
    expect(
      extractErrorMessage(axiosError(400, { message: ['navn mangler', 'telefon er ugyldig'] }), FALLBACK),
    ).toBe('navn mangler, telefon er ugyldig')
  })

  it('falls back when the response has no message', () => {
    expect(extractErrorMessage(axiosError(500, {}), FALLBACK)).toBe(FALLBACK)
    expect(extractErrorMessage(axiosError(500, undefined), FALLBACK)).toBe(FALLBACK)
  })

  it('falls back instead of using axios English text for network errors', () => {
    expect(extractErrorMessage(new AxiosError('Network Error', 'ERR_NETWORK'), FALLBACK)).toBe(FALLBACK)
  })

  it('uses the message of plain errors', () => {
    expect(extractErrorMessage(new Error('Ingen tilgang'), FALLBACK)).toBe('Ingen tilgang')
  })

  it('falls back for errors without a message and for non-errors', () => {
    expect(extractErrorMessage(new Error(''), FALLBACK)).toBe(FALLBACK)
    expect(extractErrorMessage('boom', FALLBACK)).toBe(FALLBACK)
    expect(extractErrorMessage(undefined, FALLBACK)).toBe(FALLBACK)
  })
})
