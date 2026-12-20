import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import api from '@/lib/api'
import type { Order } from '@/types'
import { useOrdersStore } from '../orders'
import { useAuthStore } from '../auth'

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const mockGet = vi.mocked(api.get)

const apiError = (status: number) =>
  new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    data: {},
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

const order = (id: string, employeeId: string, totalAmount: string): Order =>
  ({
    id,
    totalAmount,
    completedAt: '2024-01-01T12:00:00Z',
    notes: '',
    createdAt: '2024-01-01T12:00:00Z',
    updatedAt: '2024-01-01T12:00:00Z',
    booking: { id: `b${id}`, employee: { id: employeeId } },
  }) as Order

const sampleOrders = [order('1', 'e1', '299.00'), order('2', 'e2', '450.50'), order('3', 'e1', '100')]

const setUser = (role: 'admin' | 'employee', id = 'u1') => {
  useAuthStore().$patch({ user: { id, email: 'a@b.no', firstName: 'A', lastName: 'B', role } })
}

describe('Orders Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  describe('getters', () => {
    it('filters orders by employee', () => {
      const store = useOrdersStore()
      store.orders = sampleOrders

      expect(store.getOrdersByEmployee('e1').map((o) => o.id)).toEqual(['1', '3'])
      expect(store.getOrdersByEmployee('nobody')).toEqual([])
    })

    it('aggregates count and revenue per employee', () => {
      const store = useOrdersStore()
      store.orders = sampleOrders

      expect(store.getEmployeeStats).toEqual([
        { id: 'e1', count: 2, revenue: 399 },
        { id: 'e2', count: 1, revenue: 450.5 },
      ])
    })

    it('returns no stats without orders', () => {
      expect(useOrdersStore().getEmployeeStats).toEqual([])
    })
  })

  describe('fetchOrders', () => {
    it('loads all orders for admins', async () => {
      setUser('admin')
      mockGet.mockResolvedValue({ data: sampleOrders })
      const store = useOrdersStore()

      await store.fetchOrders()

      expect(mockGet).toHaveBeenCalledWith('/orders')
      expect(store.orders).toEqual(sampleOrders)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('loads only their own orders for employees', async () => {
      setUser('employee', 'emp-42')
      mockGet.mockResolvedValue({ data: [] })
      const store = useOrdersStore()

      await store.fetchOrders()

      expect(mockGet).toHaveBeenCalledWith('/orders/employee/emp-42')
    })

    it('uses the general endpoint when no user profile is loaded', async () => {
      mockGet.mockResolvedValue({ data: [] })
      const store = useOrdersStore()

      await store.fetchOrders()

      expect(mockGet).toHaveBeenCalledWith('/orders')
    })

    it('skips a second request while loading unless forced', async () => {
      let resolve: (value: unknown) => void = () => {}
      mockGet.mockReturnValue(new Promise((r) => (resolve = r)) as ReturnType<typeof api.get>)
      const store = useOrdersStore()

      const first = store.fetchOrders()
      expect(store.loading).toBe(true)

      await store.fetchOrders()
      expect(mockGet).toHaveBeenCalledTimes(1)

      const forced = store.fetchOrders(true)
      expect(mockGet).toHaveBeenCalledTimes(2)

      resolve({ data: sampleOrders })
      await Promise.all([first, forced])
      expect(store.loading).toBe(false)
    })

    it('shows a specific message on 403', async () => {
      mockGet.mockRejectedValue(apiError(403))
      const store = useOrdersStore()

      await store.fetchOrders()

      expect(store.error).toBe('Ingen tilgang: Du har ikke tillatelse til å se disse ordrene')
      expect(store.loading).toBe(false)
    })

    it.each([
      ['server errors', apiError(500)],
      ['non-axios errors', new Error('boom')],
    ])('shows a generic message for %s', async (_label, error) => {
      mockGet.mockRejectedValue(error)
      const store = useOrdersStore()

      await store.fetchOrders()

      expect(store.error).toBe('Kunne ikke hente ordrer. Vennligst prøv igjen senere.')
    })
  })
})
