import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import api from '@/lib/api'
import type { BookingView } from '@/types'
import { useBookingStore } from '../bookings'
import { useOrdersStore } from '../orders'

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const mockGet = vi.mocked(api.get)
const mockPut = vi.mocked(api.put)

const apiError = (status: number, message?: string) =>
  new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    data: message ? { message } : {},
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

const NOW = new Date(2024, 5, 10, 9, 0, 0)

const booking = (id: string, startTime: Date): BookingView => ({
  id,
  customerName: `Kunde ${id}`,
  employeeName: 'Gladys',
  serviceName: 'Standard Klipp',
  startTime: startTime.toISOString(),
  status: 'CONFIRMED',
})

const sampleBookings = [
  booking('1', new Date(2024, 5, 10, 11, 0)),
  booking('2', new Date(2024, 5, 10, 15, 30)),
  booking('3', new Date(2024, 5, 11, 10, 0)),
]

describe('Bookings Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('starts empty', () => {
    const store = useBookingStore()
    expect(store.bookings).toEqual([])
    expect(store.totalBookings).toBe(0)
    expect(store.isLoading).toBe(false)
    expect(store.error).toBeNull()
    expect(store.lastFetched).toBeNull()
  })

  describe('shouldRefetch', () => {
    it('is true before the first fetch and after the 60 s cache window', () => {
      const store = useBookingStore()
      expect(store.shouldRefetch()).toBe(true)

      store.lastFetched = Date.now()
      expect(store.shouldRefetch()).toBe(false)

      vi.setSystemTime(NOW.getTime() + 60001)
      expect(store.shouldRefetch()).toBe(true)
    })
  })

  describe('fetchDashboardStats', () => {
    it('loads upcoming bookings and calculates the metrics', async () => {
      mockGet.mockResolvedValue({ data: sampleBookings })
      const store = useBookingStore()

      await store.fetchDashboardStats()

      expect(mockGet).toHaveBeenCalledWith('/bookings/upcoming')
      expect(store.bookings).toEqual(sampleBookings)
      expect(store.lastFetched).toBe(NOW.getTime())
      expect(store.totalBookings).toBe(3)
      expect(store.todayBookings).toBe(2)
      expect(store.upcomingBookings).toBe(3)
      expect(store.isLoading).toBe(false)
    })

    it('uses the cache while fresh and refetches when forced or stale', async () => {
      mockGet.mockResolvedValue({ data: sampleBookings })
      const store = useBookingStore()

      await store.fetchDashboardStats()
      await store.fetchDashboardStats()
      expect(mockGet).toHaveBeenCalledTimes(1)
      expect(store.isLoading).toBe(false)

      await store.fetchDashboardStats(true)
      expect(mockGet).toHaveBeenCalledTimes(2)

      vi.setSystemTime(NOW.getTime() + 61000)
      await store.fetchDashboardStats()
      expect(mockGet).toHaveBeenCalledTimes(3)
    })

    it('refetches while the cached list is empty', async () => {
      mockGet.mockResolvedValue({ data: [] })
      const store = useBookingStore()

      await store.fetchDashboardStats()
      await store.fetchDashboardStats()

      expect(mockGet).toHaveBeenCalledTimes(2)
      expect(store.todayBookings).toBe(0)
    })

    it('stores a Norwegian error message on failure', async () => {
      mockGet.mockRejectedValue(apiError(500))
      const store = useBookingStore()

      await store.fetchDashboardStats()

      expect(store.error).toBe('Kunne ikke hente bestillinger')
      expect(store.isLoading).toBe(false)
      expect(store.bookings).toEqual([])
    })

    it('marks the store as loading while the request is pending', async () => {
      let resolve: (value: unknown) => void = () => {}
      mockGet.mockReturnValue(new Promise((r) => (resolve = r)) as ReturnType<typeof api.get>)
      const store = useBookingStore()

      const pending = store.fetchDashboardStats()
      expect(store.isLoading).toBe(true)

      resolve({ data: sampleBookings })
      await pending
      expect(store.isLoading).toBe(false)
    })
  })

  describe('fetchUpcomingBookings', () => {
    it('loads bookings without recalculating the metrics', async () => {
      mockGet.mockResolvedValue({ data: sampleBookings })
      const store = useBookingStore()

      await store.fetchUpcomingBookings()

      expect(mockGet).toHaveBeenCalledWith('/bookings/upcoming')
      expect(store.bookings).toEqual(sampleBookings)
      expect(store.lastFetched).toBe(NOW.getTime())
      expect(store.totalBookings).toBe(0)
    })

    it('uses the cache while fresh and refetches when forced', async () => {
      mockGet.mockResolvedValue({ data: sampleBookings })
      const store = useBookingStore()

      await store.fetchUpcomingBookings()
      await store.fetchUpcomingBookings()
      expect(mockGet).toHaveBeenCalledTimes(1)

      await store.fetchUpcomingBookings(true)
      expect(mockGet).toHaveBeenCalledTimes(2)
    })

    it('stores the backend message on failure', async () => {
      mockGet.mockRejectedValue(apiError(400, 'Ugyldig forespørsel'))
      const store = useBookingStore()

      await store.fetchUpcomingBookings()

      expect(store.error).toBe('Ugyldig forespørsel')
      expect(store.isLoading).toBe(false)
    })

    it('falls back to a Norwegian message on network errors', async () => {
      mockGet.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'))
      const store = useBookingStore()

      await store.fetchUpcomingBookings()

      expect(store.error).toBe('Kunne ikke hente kommende bestillinger')
    })
  })

  describe('completeBooking', () => {
    it('completes the booking and force-refreshes bookings and orders', async () => {
      mockPut.mockResolvedValue({ data: {} })
      mockGet.mockResolvedValue({ data: sampleBookings })
      const store = useBookingStore()
      const ordersStore = useOrdersStore()
      const fetchOrders = vi.spyOn(ordersStore, 'fetchOrders').mockResolvedValue()

      await expect(store.completeBooking('1')).resolves.toBe(true)

      expect(mockPut).toHaveBeenCalledWith('/bookings/1/complete')
      expect(mockGet).toHaveBeenCalledWith('/bookings/upcoming')
      expect(fetchOrders).toHaveBeenCalledWith(true)
      expect(store.totalBookings).toBe(3)
    })

    it('returns false and stores the error on failure', async () => {
      mockPut.mockRejectedValue(apiError(403))
      const store = useBookingStore()

      await expect(store.completeBooking(7)).resolves.toBe(false)

      expect(mockPut).toHaveBeenCalledWith('/bookings/7/complete')
      expect(store.error).toBe('Ingen tilgang: Du har ikke tillatelse til å se denne ressursen')
    })

    it('falls back to the Norwegian completion message', async () => {
      mockPut.mockRejectedValue(apiError(500))
      const store = useBookingStore()

      await store.completeBooking('1')

      expect(store.error).toBe('Kunne ikke fullføre bestilling')
    })
  })

  describe('cancelBooking', () => {
    it('cancels and force-refreshes the list', async () => {
      mockPut.mockResolvedValue({ data: {} })
      mockGet.mockResolvedValue({ data: sampleBookings.slice(1) })
      const store = useBookingStore()

      await expect(store.cancelBooking('1')).resolves.toBe(true)

      expect(mockPut).toHaveBeenCalledWith('/bookings/1/cancel')
      expect(store.bookings).toHaveLength(2)
    })

    it('returns false and stores the error on failure', async () => {
      mockPut.mockRejectedValue(apiError(500))
      const store = useBookingStore()

      await expect(store.cancelBooking('1')).resolves.toBe(false)
      expect(store.error).toBe('Kunne ikke kansellere bestilling')
    })
  })

  describe('updateBooking', () => {
    it('updates and force-refreshes the list', async () => {
      mockPut.mockResolvedValue({ data: {} })
      mockGet.mockResolvedValue({ data: sampleBookings })
      const store = useBookingStore()

      await expect(store.updateBooking('2', { notes: 'Kort' })).resolves.toBe(true)

      expect(mockPut).toHaveBeenCalledWith('/bookings/2', { notes: 'Kort' })
      expect(mockGet).toHaveBeenCalledTimes(1)
    })

    it('returns false and stores the error on failure', async () => {
      mockPut.mockRejectedValue(apiError(500))
      const store = useBookingStore()

      await expect(store.updateBooking('2', { notes: 'Kort' })).resolves.toBe(false)
      expect(store.error).toBe('Kunne ikke oppdatere bestilling')
    })
  })
})
