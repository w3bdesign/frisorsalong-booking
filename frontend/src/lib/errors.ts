import { AxiosError } from 'axios'

export interface ApiErrorResponse {
  message?: string | string[]
}

export const SESSION_EXPIRED_MESSAGE = 'Økt utløpt. Vennligst logg inn igjen.'
export const FORBIDDEN_MESSAGE = 'Ingen tilgang: Du har ikke tillatelse til å se denne ressursen'

/**
 * Extracts a user-facing Norwegian error message from an API error.
 * Prefers the backend's own message; network failures and responses without a
 * message fall back to the caller's Norwegian text instead of axios' English one.
 */
export function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const status = error.response?.status
    if (status === 401) return SESSION_EXPIRED_MESSAGE
    if (status === 403) return FORBIDDEN_MESSAGE
    const data = error.response?.data as ApiErrorResponse | undefined
    if (data?.message) {
      return Array.isArray(data.message) ? data.message.join(', ') : data.message
    }
    return fallback
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return fallback
}
