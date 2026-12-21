import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import api from '@/lib/api'
import { useQueueStore, type QueueTicket } from '../queue'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('@/lib/env', () => ({ SHOP_CODE: 'SHOP123' }))

const mockGet = vi.mocked(api.get)
const mockPost = vi.mocked(api.post)

const ticket: QueueTicket = {
  id: 'booking-1',
  firstName: 'Kari',
  serviceName: 'Standardklipp',
  status: 'confirmed',
  position: 2,
  estimatedWaitingTime: 20,
}
const params = { serviceId: 'service-1', firstName: 'Kari' }

const apiError = (status: number, message?: string) =>
  new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    data: message ? { message } : {},
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

const headersOfCall = (index: number) =>
  (mockPost.mock.calls[index][2] as { headers: Record<string, string> }).headers

describe('Queue store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('joins the queue with the shop code and an idempotency key', async () => {
    mockPost.mockResolvedValueOnce({ data: ticket })
    const store = useQueueStore()

    await expect(store.joinQueue(params)).resolves.toEqual(ticket)

    expect(mockPost).toHaveBeenCalledWith('/queue', params, expect.anything())
    expect(headersOfCall(0)['X-Shop-Code']).toBe('SHOP123')
    expect(headersOfCall(0)['Idempotency-Key']).toMatch(/^[0-9a-f]{32}$/)
    expect(store.ticket).toEqual(ticket)
    expect(store.isJoining).toBe(false)
  })

  it('shows the backend message and reuses the key only when retrying after a server error', async () => {
    const store = useQueueStore()
    mockPost.mockRejectedValueOnce(apiError(503))
    await expect(store.joinQueue(params)).resolves.toBeNull()
    expect(store.error).toBe('Kunne ikke sette deg i køen. Prøv igjen.')

    mockPost.mockRejectedValueOnce(apiError(429, 'Dagens grense for bestillinger er nådd'))
    await store.joinQueue(params)
    expect(store.error).toBe('Dagens grense for bestillinger er nådd')
    expect(headersOfCall(1)['Idempotency-Key']).toBe(headersOfCall(0)['Idempotency-Key'])

    mockPost.mockResolvedValueOnce({ data: ticket })
    await store.joinQueue(params)
    expect(headersOfCall(2)['Idempotency-Key']).not.toBe(headersOfCall(1)['Idempotency-Key'])
    expect(store.error).toBeNull()
  })

  it('loads a ticket and clears an earlier error', async () => {
    const store = useQueueStore()
    mockGet.mockRejectedValueOnce(apiError(404, 'Fant ikke plassen i køen'))
    await store.fetchTicket('missing')
    expect(store.error).toBe('Fant ikke plassen i køen')

    mockGet.mockResolvedValueOnce({ data: ticket })
    await store.fetchTicket('booking-1')
    expect(mockGet).toHaveBeenLastCalledWith('/queue/booking-1')
    expect(store.ticket).toEqual(ticket)
    expect(store.error).toBeNull()
  })

  it('falls back to a Norwegian message when a ticket cannot be loaded', async () => {
    const store = useQueueStore()
    mockGet.mockRejectedValueOnce(new AxiosError('Network Error'))
    await store.fetchTicket('booking-1')
    expect(store.error).toBe('Fant ikke plassen din i køen.')
  })
})
