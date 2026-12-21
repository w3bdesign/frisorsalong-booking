import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useDisplayStore } from '../display'
import api from '@/lib/api'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }))

describe('Display Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const STAFF = [
    { id: 'ola', firstName: 'Ola' },
    { id: 'kari', firstName: 'Kari' },
  ]
  const queueResponse = (count: number, estimatedWaitForNewCustomer: number | null = 0) => ({
    data: {
      count,
      customers: Array.from({ length: count }, (_, i) => ({
        firstName: `Kunde ${String(i + 1)}`,
        estimatedWaitingTime: (i + 1) * 10,
        employeeId: STAFF[i % STAFF.length].id,
      })),
      staff: STAFF,
      estimatedWaitForNewCustomer,
    },
  })

  it('shows the staff working now, with a colour each', async () => {
    const store = useDisplayStore()
    expect(store.employees).toEqual([])

    const seven = Array.from({ length: 7 }, (_, i) => ({ id: `e${String(i)}`, firstName: `Ansatt ${String(i)}` }))
    vi.mocked(api.get).mockResolvedValueOnce({ data: { ...queueResponse(0).data, staff: seven } })
    await store.fetchWaitingSlots()

    expect(store.activeEmployees.map((employee) => employee.name)).toEqual(seven.map((member) => member.firstName))
    // The palette repeats after six colours.
    expect(store.employees[6].color).toBe(store.employees[0].color)
    expect(store.colorOf('e1')).toBe(store.employees[1].color)
    // A customer whose employee went off duty is shown in grey.
    expect(store.colorOf('gone')).toBe('bg-gray-400')
  })

  it('manages waiting slots', async () => {
    // Setup mock API response
    vi.mocked(api.get).mockResolvedValue({
      data: {
        count: 1,
        customers: [{ firstName: 'Test', estimatedWaitingTime: 15, employeeId: 'ola' }],
        staff: STAFF,
        estimatedWaitForNewCustomer: 0,
      },
    })

    const store = useDisplayStore()

    // Check initial state
    expect(store.waitingSlots).toHaveLength(0)
    expect(store.waitingCount).toBeNull() // Initially null while loading
    expect(store.hasAvailableSlot).toBeNull() // Initially null while loading

    // Fetch data
    await store.fetchWaitingSlots()

    // Check updated state
    expect(store.waitingSlots).toHaveLength(1)
    expect(store.waitingCount).toBe(1)
    expect(store.waitingSlots[0]).toMatchObject({
      customerName: 'Test',
      estimatedTime: 15,
    })
  })

  it('handles API errors', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('API Error'))
    const store = useDisplayStore()

    await store.fetchWaitingSlots()

    expect(store.error).toBe('Kunne ikke hente venteliste')
    expect(store.waitingSlots).toHaveLength(0)
    expect(store.waitingCount).toBeNull()
    expect(store.hasAvailableSlot).toBeNull()
  })

  it('is "Ledig" only when someone working has nobody in line', async () => {
    const store = useDisplayStore()
    expect(store.hasAvailableSlot).toBeNull()

    vi.mocked(api.get).mockResolvedValueOnce(queueResponse(3, 25))
    await store.fetchWaitingSlots()
    expect(store.hasAvailableSlot).toBe(false)
    expect(store.estimatedWaitForNewCustomer).toBe(25)

    vi.mocked(api.get).mockResolvedValueOnce(queueResponse(1, 0))
    await store.fetchWaitingSlots(true)
    expect(store.hasAvailableSlot).toBe(true)
  })

  it('puts every customer under the employee they wait for', async () => {
    vi.mocked(api.get).mockResolvedValue(queueResponse(3))
    const store = useDisplayStore()

    await store.fetchWaitingSlots()

    expect(api.get).toHaveBeenCalledWith('/bookings/upcoming/count')
    expect(store.waitingSlots.map((slot) => [slot.id, slot.assignedTo])).toEqual([
      ['slot-1', 'ola'],
      ['slot-2', 'kari'],
      ['slot-3', 'ola'],
    ])
  })

  it('serves fresh data from the cache and refetches once it is stale', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2024-01-01T12:00:00Z'))
    vi.mocked(api.get).mockResolvedValue(queueResponse(1))
    const store = useDisplayStore()

    expect(store.shouldRefetch()).toBe(true)
    await store.fetchWaitingSlots()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(store.lastUpdate).toEqual(new Date('2024-01-01T12:00:00Z'))

    // Within the 30 s cache window nothing is fetched
    vi.setSystemTime(new Date('2024-01-01T12:00:20Z'))
    expect(store.shouldRefetch()).toBe(false)
    await store.fetchWaitingSlots()
    expect(api.get).toHaveBeenCalledTimes(1)

    // After the cache window expires the data is refetched, with no forced refresh needed
    vi.setSystemTime(new Date('2024-01-01T12:00:31Z'))
    expect(store.shouldRefetch()).toBe(true)
    await store.fetchWaitingSlots()
    expect(api.get).toHaveBeenCalledTimes(2)

    // A forced refresh bypasses the cache
    await store.fetchWaitingSlots(true)
    expect(api.get).toHaveBeenCalledTimes(3)
  })

  it('refreshes a non-empty queue on every poll', async () => {
    vi.useFakeTimers()
    vi.mocked(api.get).mockResolvedValue(queueResponse(2))
    const store = useDisplayStore()

    store.startPolling()
    await vi.advanceTimersByTimeAsync(0)
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(store.waitingSlots).toHaveLength(2)

    await vi.advanceTimersByTimeAsync(30_001)
    expect(api.get).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(30_001)
    expect(api.get).toHaveBeenCalledTimes(3)

    store.stopPolling()
  })

  it('refetches when the cached queue is empty', async () => {
    vi.mocked(api.get).mockResolvedValue(queueResponse(0))
    const store = useDisplayStore()

    await store.fetchWaitingSlots()
    await store.fetchWaitingSlots()

    expect(api.get).toHaveBeenCalledTimes(2)
    expect(store.waitingCount).toBe(0)
    expect(store.hasAvailableSlot).toBe(true)
  })

  it('logs and resets the queue when the request fails', async () => {
    const failure = new Error('API Error')
    vi.mocked(api.get).mockResolvedValueOnce(queueResponse(2)).mockRejectedValueOnce(failure)
    const store = useDisplayStore()

    await store.fetchWaitingSlots()
    expect(store.waitingSlots).toHaveLength(2)

    await store.fetchWaitingSlots(true)
    expect(console.error).toHaveBeenCalledWith('Error fetching waiting slots:', failure)
    expect(store.waitingSlots).toEqual([])
    expect(store.waitingCount).toBeNull()
    expect(store.isLoading).toBe(false)
  })

  it('reports no availability while a fetch is in flight', async () => {
    let resolve: (value: unknown) => void = vi.fn()
    vi.mocked(api.get).mockReturnValue(new Promise((r) => (resolve = r)))
    const store = useDisplayStore()
    store.waitingCount = 0

    const pending = store.fetchWaitingSlots()
    expect(store.isLoading).toBe(true)
    expect(store.hasAvailableSlot).toBeNull()

    resolve(queueResponse(0))
    await pending
    expect(store.hasAvailableSlot).toBe(true)
  })

  it('updates the last update timestamp on demand', () => {
    vi.useFakeTimers()
    const store = useDisplayStore()

    vi.setSystemTime(new Date('2024-02-02T08:00:00Z'))
    store.updateLastUpdate()

    expect(store.lastUpdate).toEqual(new Date('2024-02-02T08:00:00Z'))
  })

  describe('polling', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.mocked(api.get).mockResolvedValue(queueResponse(1))
    })

    it('fetches immediately and refetches on the interval tick when nothing is cached', async () => {
      vi.mocked(api.get)
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(queueResponse(1))
      const store = useDisplayStore()

      store.startPolling()
      await vi.advanceTimersByTimeAsync(0)
      expect(api.get).toHaveBeenCalledTimes(1)
      expect(store.error).toBe('Kunne ikke hente venteliste')

      await vi.advanceTimersByTimeAsync(30000)
      expect(api.get).toHaveBeenCalledTimes(2)
      expect(store.error).toBeNull()
      expect(store.waitingSlots).toHaveLength(1)

      store.stopPolling()
    })

    it('does not start a second interval when already polling', async () => {
      const setIntervalSpy = vi.spyOn(window, 'setInterval')
      const store = useDisplayStore()

      store.startPolling()
      store.startPolling()
      await vi.advanceTimersByTimeAsync(0)

      expect(setIntervalSpy).toHaveBeenCalledTimes(1)
      expect(api.get).toHaveBeenCalledTimes(1)

      store.cleanup()
    })

    it('stops polling and allows restarting afterwards', async () => {
      const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval')
      const store = useDisplayStore()

      store.startPolling()
      await vi.advanceTimersByTimeAsync(0)
      store.cleanup()
      expect(clearIntervalSpy).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(120000)
      expect(api.get).toHaveBeenCalledTimes(1)

      // Stopping again is a no-op
      store.stopPolling()
      expect(clearIntervalSpy).toHaveBeenCalledTimes(1)

      store.startPolling()
      await vi.advanceTimersByTimeAsync(0)
      expect(api.get).toHaveBeenCalledTimes(2)
      store.stopPolling()
    })
  })
})
