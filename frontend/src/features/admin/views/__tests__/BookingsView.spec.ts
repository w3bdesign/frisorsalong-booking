import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { must } from '@/__tests__/must'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import BookingsView from '../BookingsView.vue'
import BookingEditModal from '../../components/BookingEditModal.vue'
import { useBookingStore } from '../../stores/bookings'
import { useOrdersStore } from '../../stores/orders'
import type { BookingView } from '@/types'

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const booking = (overrides: Partial<BookingView> = {}): BookingView => ({
  id: 'b1',
  customerName: 'Kari Nordmann',
  employeeName: 'Ola Frisør',
  serviceName: 'Standard Klipp',
  startTime: '2024-06-01T10:00:00Z',
  status: 'PENDING',
  ...overrides,
})

function mountView(bookings: BookingView[] = []) {
  const pinia = createTestingPinia({ createSpy: vi.fn })
  const bookingStore = useBookingStore(pinia)
  const ordersStore = useOrdersStore(pinia)
  bookingStore.bookings = bookings
  const wrapper = mount(BookingsView, { global: { plugins: [pinia] } })
  return { wrapper, bookingStore, ordersStore }
}

const button = (wrapper: VueWrapper, label: string, index = 0) =>
  wrapper.findAll('button').filter((b) => b.text() === label)[index]

describe('BookingsView', () => {
  let confirmSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches upcoming bookings on mount', () => {
    const { bookingStore } = mountView()

    expect(bookingStore.fetchUpcomingBookings).toHaveBeenCalledWith()
  })

  it('shows the loading state', () => {
    const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { bookings: { isLoading: true } } })
    const wrapper = mount(BookingsView, { global: { plugins: [pinia] } })

    expect(wrapper.text()).toContain('Laster bestillinger...')
  })

  it('shows the error state', () => {
    const pinia = createTestingPinia({
      createSpy: vi.fn,
      initialState: { bookings: { error: 'Kunne ikke hente kommende bestillinger' } },
    })
    const wrapper = mount(BookingsView, { global: { plugins: [pinia] } })

    expect(wrapper.find('td.text-red-700').text()).toBe('Kunne ikke hente kommende bestillinger')
  })

  it('shows the empty state', () => {
    const { wrapper } = mountView()

    expect(wrapper.text()).toContain('Ingen bestillinger funnet')
  })

  it('lists only active bookings with status badges and counts', () => {
    const { wrapper } = mountView([
      booking({ id: 'b1', status: 'PENDING', customerName: 'Pending Kunde' }),
      booking({ id: 'b2', status: 'confirmed' as BookingView['status'], customerName: 'Bekreftet Kunde' }),
      booking({ id: 'b3', status: 'CANCELLED', customerName: 'Kansellert Kunde' }),
      booking({ id: 'b4', status: 'COMPLETED', customerName: 'Ferdig Kunde' }),
    ])

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('Pending Kunde')
    expect(rows[0].text()).toContain('Standard Klipp')
    expect(rows[0].text()).toContain('Ola Frisør')
    expect(rows[0].find('span.bg-yellow-100').text()).toBe('Venter')
    expect(rows[0].text()).toContain('Bekreft')
    expect(rows[0].text()).not.toContain('Fullfør')
    expect(rows[1].find('span.bg-green-100').text()).toBe('Bekreftet')
    expect(rows[1].text()).toContain('Fullfør')
    expect(wrapper.text()).not.toContain('Kansellert Kunde')

    const cardValues = wrapper.findAll('p.text-3xl').map((p) => p.text())
    expect(cardValues).toEqual(['4', '2'])
  })

  it('shows a fallback when the booking date cannot be formatted', () => {
    const { wrapper } = mountView([booking({ startTime: 'not-a-date' })])

    expect(wrapper.find('tbody tr td').text()).toBe('Dato ikke tilgjengelig')
    expect(console.error).toHaveBeenCalled()
  })

  it('shows each booking as a card on small screens and as a table row on large ones', () => {
    const { wrapper } = mountView([booking()])

    const cards = wrapper.find('[data-test="booking-cards"]')
    expect(cards.classes()).toContain('lg:hidden')
    expect(cards.findAll('li')).toHaveLength(1)
    expect(cards.text()).toContain('Kari Nordmann')
    expect(wrapper.find('table').element.closest('.hidden.lg\\:block')).not.toBeNull()
  })

  it('wires the table row actions the same way as the cards', async () => {
    const { wrapper, bookingStore } = mountView([
      booking(),
      booking({ id: 'b2', status: 'CONFIRMED', customerName: 'Per' }),
    ])
    vi.mocked(bookingStore.updateBooking).mockResolvedValue(true)
    vi.mocked(bookingStore.completeBooking).mockResolvedValue(true)
    vi.mocked(bookingStore.cancelBooking).mockResolvedValue(true)
    const tableButton = (label: string) =>
      must(wrapper.find('table').findAll('button').find((b) => b.text() === label))

    await tableButton('Bekreft').trigger('click')
    await tableButton('Fullfør').trigger('click')
    await tableButton('Kanseller').trigger('click')
    await tableButton('Rediger').trigger('click')
    await flushPromises()

    expect(bookingStore.updateBooking).toHaveBeenCalledWith('b1', { status: 'CONFIRMED' })
    expect(bookingStore.completeBooking).toHaveBeenCalledWith('b2')
    expect(bookingStore.cancelBooking).toHaveBeenCalledWith('b1')
    expect(wrapper.findComponent(BookingEditModal).props('isOpen')).toBe(true)
  })

  it('confirms a pending booking', async () => {
    const { wrapper, bookingStore } = mountView([booking()])
    vi.mocked(bookingStore.updateBooking).mockResolvedValue(true)

    await button(wrapper, 'Bekreft').trigger('click')
    await flushPromises()

    expect(bookingStore.updateBooking).toHaveBeenCalledWith('b1', { status: 'CONFIRMED' })
    expect(console.log).toHaveBeenCalledWith('Booking confirmed')
  })

  it('does not log success when confirming fails', async () => {
    const { wrapper, bookingStore } = mountView([booking()])
    vi.mocked(bookingStore.updateBooking).mockResolvedValue(false)

    await button(wrapper, 'Bekreft').trigger('click')
    await flushPromises()

    expect(bookingStore.updateBooking).toHaveBeenCalled()
    expect(console.log).not.toHaveBeenCalledWith('Booking confirmed')
  })

  it('completes a confirmed booking and refreshes bookings and orders', async () => {
    const { wrapper, bookingStore, ordersStore } = mountView([booking({ status: 'CONFIRMED' })])
    vi.mocked(bookingStore.completeBooking).mockResolvedValue(true)

    await button(wrapper, 'Fullfør').trigger('click')
    await flushPromises()

    expect(confirmSpy).toHaveBeenCalledWith(
      'Er du sikker på at du vil markere denne bestillingen som fullført?',
    )
    expect(bookingStore.completeBooking).toHaveBeenCalledWith('b1')
    expect(bookingStore.fetchUpcomingBookings).toHaveBeenCalledWith(true)
    expect(ordersStore.fetchOrders).toHaveBeenCalledWith(true)
  })

  it('reports a failed completion without refreshing', async () => {
    const { wrapper, bookingStore, ordersStore } = mountView([booking({ status: 'CONFIRMED' })])
    vi.mocked(bookingStore.completeBooking).mockResolvedValue(false)

    await button(wrapper, 'Fullfør').trigger('click')
    await flushPromises()

    expect(console.error).toHaveBeenCalledWith('Failed to complete booking')
    expect(ordersStore.fetchOrders).not.toHaveBeenCalled()
  })

  it('does nothing when completion is not confirmed', async () => {
    confirmSpy.mockReturnValue(false)
    const { wrapper, bookingStore } = mountView([booking({ status: 'CONFIRMED' })])

    await button(wrapper, 'Fullfør').trigger('click')

    expect(bookingStore.completeBooking).not.toHaveBeenCalled()
  })

  it('cancels a booking after confirmation', async () => {
    const { wrapper, bookingStore } = mountView([booking()])
    vi.mocked(bookingStore.cancelBooking).mockResolvedValue(true)

    await button(wrapper, 'Kanseller').trigger('click')
    await flushPromises()

    expect(confirmSpy).toHaveBeenCalledWith('Er du sikker på at du vil kansellere denne bestillingen?')
    expect(bookingStore.cancelBooking).toHaveBeenCalledWith('b1')
    expect(console.log).toHaveBeenCalledWith('Bestilling kansellert')
  })

  it('does not log when cancellation fails', async () => {
    const { wrapper, bookingStore } = mountView([booking()])
    vi.mocked(bookingStore.cancelBooking).mockResolvedValue(false)

    await button(wrapper, 'Kanseller').trigger('click')
    await flushPromises()

    expect(bookingStore.cancelBooking).toHaveBeenCalledWith('b1')
    expect(console.log).not.toHaveBeenCalledWith('Bestilling kansellert')
  })

  it('does not cancel when the user declines', async () => {
    confirmSpy.mockReturnValue(false)
    const { wrapper, bookingStore } = mountView([booking()])

    await button(wrapper, 'Kanseller').trigger('click')

    expect(bookingStore.cancelBooking).not.toHaveBeenCalled()
  })

  it('opens the edit modal, saves and closes on success', async () => {
    const { wrapper, bookingStore } = mountView([booking()])
    vi.mocked(bookingStore.updateBooking).mockResolvedValue(true)

    await button(wrapper, 'Rediger').trigger('click')
    expect(wrapper.text()).toContain('Rediger bestilling')

    await button(wrapper, 'Lagre endringer').trigger('click')
    await flushPromises()

    expect(bookingStore.updateBooking).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ id: 'b1', status: 'PENDING' }),
    )
    expect(wrapper.text()).not.toContain('Rediger bestilling')
  })

  it('keeps the edit modal open when saving fails', async () => {
    const { wrapper, bookingStore } = mountView([booking()])
    vi.mocked(bookingStore.updateBooking).mockResolvedValue(false)

    await button(wrapper, 'Rediger').trigger('click')
    await button(wrapper, 'Lagre endringer').trigger('click')
    await flushPromises()

    expect(bookingStore.updateBooking).toHaveBeenCalled()
    expect(wrapper.text()).toContain('Rediger bestilling')
  })

  it('closes the edit modal on cancel', async () => {
    const { wrapper } = mountView([booking()])

    await button(wrapper, 'Rediger').trigger('click')
    await button(wrapper, 'Avbryt').trigger('click')

    expect(wrapper.text()).not.toContain('Rediger bestilling')
    expect(wrapper.findComponent(BookingEditModal).props('booking')).toBeNull()
  })

  it('ignores a save when no booking is selected', async () => {
    const { wrapper, bookingStore } = mountView([booking()])

    wrapper.findComponent(BookingEditModal).vm.$emit('save', { status: 'CONFIRMED' })
    await flushPromises()

    expect(bookingStore.updateBooking).not.toHaveBeenCalled()
  })

  it('uses h2 card titles under the page h1 and names each row action', () => {
    const { wrapper } = mountView([booking()])

    expect(wrapper.find('h1').text()).toBe('Bestillinger')
    expect(wrapper.findAll('h2').map((h) => h.text())).toContain('Totalt antall bestillinger')
    expect(button(wrapper, 'Rediger').attributes('aria-label')).toBe('Rediger bestilling for Kari Nordmann')
    expect(wrapper.find('[role="region"]').attributes('aria-labelledby')).toBe('active-bookings-title')
  })
})
