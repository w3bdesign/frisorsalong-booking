import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/lib/api'
import QueueTicketView from '../QueueTicketView.vue'
import { useQueueStore, type QueueTicket } from '../../stores/queue'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const route = { params: { id: 'booking-1' } }
vi.mock('vue-router', () => ({ useRoute: () => route }))

const mockGet = vi.mocked(api.get)

const ticket = (overrides: Partial<QueueTicket> = {}): QueueTicket => ({
  id: 'booking-1',
  firstName: 'Kari',
  serviceName: 'Standardklipp',
  status: 'confirmed',
  position: 2,
  estimatedWaitingTime: 20,
  ...overrides,
})

function mountView() {
  const push = vi.fn()
  const wrapper = mount(QueueTicketView, { global: { mocks: { $router: { push } } } })
  return { wrapper, push }
}

describe('QueueTicketView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows a loading state, then the place and the wait', async () => {
    mockGet.mockResolvedValue({ data: ticket() })
    const { wrapper } = mountView()
    expect(wrapper.find('output').text()).toBe('Henter plassen din...')

    await flushPromises()

    expect(mockGet).toHaveBeenCalledWith('/queue/booking-1')
    expect(wrapper.text()).toContain('Hei Kari! Du står i køen for Standardklipp.')
    expect(wrapper.find('[data-test="position"]').text()).toBe('2')
    expect(wrapper.find('[data-test="wait"]').text()).toBe('Ca. 20 min ventetid')
    wrapper.unmount()
  })

  it('tells the customer when it is their turn', async () => {
    mockGet.mockResolvedValue({ data: ticket({ position: 1, estimatedWaitingTime: 0 }) })
    const { wrapper } = mountView()
    await flushPromises()

    expect(wrapper.find('[data-test="wait"]').text()).toBe('Det er din tur nå')
    wrapper.unmount()
  })

  it('refreshes every 15 seconds while waiting and stops once the customer has left the queue', async () => {
    mockGet
      .mockResolvedValueOnce({ data: ticket() })
      .mockResolvedValueOnce({ data: ticket({ position: 1, estimatedWaitingTime: 0 }) })
      .mockResolvedValueOnce({ data: ticket({ status: 'completed', position: null, estimatedWaitingTime: null }) })
    const { wrapper } = mountView()
    await flushPromises()

    await vi.advanceTimersByTimeAsync(15_000)
    expect(wrapper.find('[data-test="position"]').text()).toBe('1')

    await vi.advanceTimersByTimeAsync(15_000)
    expect(wrapper.find('[data-test="left-queue"]').text()).toContain('Takk for besøket!')

    await vi.advanceTimersByTimeAsync(60_000)
    expect(mockGet).toHaveBeenCalledTimes(3)
    wrapper.unmount()
  })

  it.each([
    ['cancelled', 'Plassen din er kansellert'],
    ['no_show', 'Du er ikke lenger i køen'],
    ['confirmed', 'Du er ikke i dagens kø'],
  ] as const)('explains a %s ticket that is no longer in the queue', async (status, title) => {
    mockGet.mockResolvedValue({ data: ticket({ status, position: null, estimatedWaitingTime: null }) })
    const { wrapper } = mountView()
    await flushPromises()

    expect(wrapper.find('h2').text()).toBe(title)
    wrapper.unmount()
  })

  it('shows an error with a way back when the ticket cannot be loaded', async () => {
    mockGet.mockRejectedValue(new Error('Fant ikke plassen i køen'))
    const { wrapper, push } = mountView()
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('Fant ikke plassen i køen')
    await wrapper.find('[role="alert"] button').trigger('click')
    expect(push).toHaveBeenCalledWith('/')
    wrapper.unmount()
  })

  it('keeps the last known place when a refresh fails', async () => {
    mockGet.mockResolvedValueOnce({ data: ticket() }).mockRejectedValueOnce(new Error('offline'))
    const { wrapper } = mountView()
    await flushPromises()

    await vi.advanceTimersByTimeAsync(15_000)

    expect(wrapper.find('[data-test="position"]').text()).toBe('2')
    wrapper.unmount()
  })

  it('reuses the ticket from joining only when it is the same booking', async () => {
    const store = useQueueStore()
    let resolveGet: ((value: { data: QueueTicket }) => void) | undefined
    mockGet.mockReturnValue(new Promise((resolve) => { resolveGet = resolve }))

    store.ticket = ticket()
    const same = mountView()
    expect(same.wrapper.find('[data-test="position"]').text()).toBe('2')
    same.wrapper.unmount()

    store.ticket = ticket({ id: 'someone-else' })
    const other = mountView()
    await flushPromises() // the request is still pending, so this only lets Vue re-render
    expect(other.wrapper.find('output').exists()).toBe(true)

    resolveGet?.({ data: ticket() })
    await flushPromises()
    other.wrapper.unmount()
  })

  it('offers a way back to the front page from every state', async () => {
    mockGet.mockResolvedValueOnce({ data: ticket() })
    const { wrapper, push } = mountView()
    await flushPromises()
    await wrapper.find('section button').trigger('click')
    expect(push).toHaveBeenCalledWith('/')
    wrapper.unmount()

    mockGet.mockResolvedValueOnce({ data: ticket({ status: 'completed', position: null, estimatedWaitingTime: null }) })
    const left = mountView()
    await flushPromises()
    await left.wrapper.find('[data-test="left-queue"] button').trigger('click')
    expect(left.push).toHaveBeenCalledWith('/')
    left.wrapper.unmount()
  })
})
