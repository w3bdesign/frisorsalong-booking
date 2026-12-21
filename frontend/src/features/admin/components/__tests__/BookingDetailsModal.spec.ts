import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import BookingDetailsModal from '../BookingDetailsModal.vue'
import api from '@/lib/api'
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
  status: 'CONFIRMED',
  ...overrides,
})

const mountModal = (props: { isOpen: boolean; booking: BookingView | null }) =>
  mount(BookingDetailsModal, { props })

describe('BookingDetailsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({ data: '' })
  })

  it('renders nothing and fetches nothing when closed', () => {
    const wrapper = mountModal({ isOpen: false, booking: booking() })

    expect(wrapper.text()).toBe('')
    expect(api.get).not.toHaveBeenCalled()
  })

  it('does not fetch a payment when no booking is selected', () => {
    const wrapper = mountModal({ isOpen: true, booking: null })

    expect(api.get).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Bestillingsdetaljer')
    expect(wrapper.text()).toContain('Ukjent')
    expect(wrapper.find('#booking-datetime').text()).toBe('')
  })

  it('shows booking details and notes', async () => {
    const wrapper = mountModal({ isOpen: true, booking: booking({ notes: 'Kort på sidene' }) })
    await flushPromises()

    expect(wrapper.find('#customer-name').text()).toBe('Kari Nordmann')
    expect(wrapper.find('#employee-name').text()).toBe('Ola Frisør')
    expect(wrapper.find('#service-name').text()).toBe('Standard Klipp')
    expect(wrapper.find('#booking-datetime').text()).toContain('2024')
    expect(wrapper.find('#booking-notes').text()).toBe('Kort på sidene')
  })

  it('hides the notes section when there are no notes', () => {
    const wrapper = mountModal({ isOpen: true, booking: booking() })

    expect(wrapper.find('#booking-notes').exists()).toBe(false)
  })

  it.each([
    ['CONFIRMED', 'Bekreftet', 'bg-green-100'],
    ['pending', 'Venter', 'bg-yellow-100'],
    ['AWAITING_PAYMENT', 'Venter på betaling', 'bg-yellow-100'],
    ['CANCELLED', 'Kansellert', 'bg-red-100'],
    ['COMPLETED', 'Fullført', 'bg-blue-100'],
    ['SOMETHING_ELSE', 'Ukjent', 'bg-gray-100'],
  ])('shows status %s as %s', (status, text, colorClass) => {
    const wrapper = mountModal({
      isOpen: true,
      booking: booking({ status: status as BookingView['status'] }),
    })

    const badge = wrapper.find('#booking-status span')
    expect(badge.text()).toBe(text)
    expect(badge.classes()).toContain(colorClass)
  })

  it('shows a fallback text when the date cannot be formatted', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const wrapper = mountModal({ isOpen: true, booking: booking({ startTime: 'not-a-date' }) })

    expect(wrapper.find('#booking-datetime').text()).toBe('Dato ikke tilgjengelig')
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('shows a loading text while the payment is being fetched', async () => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => undefined))
    const wrapper = mountModal({ isOpen: true, booking: booking() })
    await wrapper.vm.$nextTick()

    expect(api.get).toHaveBeenCalledWith('/payments/booking/b1')
    expect(wrapper.text()).toContain('Henter betaling...')
  })

  it('shows the online payment for the booking', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: { status: 'captured', amount: 299, currency: 'NOK', provider: 'fake', failureReason: null },
    })
    const wrapper = mountModal({ isOpen: true, booking: booking() })
    await flushPromises()

    const text = wrapper.find('[data-test="payment"]').text()
    expect(text).toContain('Betalt')
    expect(text).toContain('299')
    expect(text).toContain('via testbetaling')
    expect(wrapper.find('.text-red-600').exists()).toBe(false)
  })

  it('shows the failure reason, raw unknown statuses and real provider names', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        status: 'weird',
        amount: 100,
        currency: 'NOK',
        provider: 'Vipps',
        failureReason: 'Kortet ble avvist',
      },
    })
    const wrapper = mountModal({ isOpen: true, booking: booking() })
    await flushPromises()

    const text = wrapper.find('[data-test="payment"]').text()
    expect(text).toContain('weird')
    expect(text).toContain('via Vipps')
    expect(wrapper.find('.text-red-600').text()).toBe('Kortet ble avvist')
  })

  it('shows "pay in salon" when there is no online payment', async () => {
    const wrapper = mountModal({ isOpen: true, booking: booking() })
    await flushPromises()

    expect(wrapper.find('[data-test="payment"]').text()).toBe(
      'Ikke betalt på nett (betales i salongen)',
    )
  })

  it('treats a failed payment lookup as no online payment', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('boom'))
    const wrapper = mountModal({ isOpen: true, booking: booking() })
    await flushPromises()

    expect(wrapper.find('[data-test="payment"]').text()).toContain('betales i salongen')
    expect(wrapper.text()).not.toContain('Henter betaling...')
  })

  it('refetches when the selected booking changes', async () => {
    const wrapper = mountModal({ isOpen: true, booking: booking() })
    await flushPromises()
    await wrapper.setProps({ booking: booking({ id: 'b2' }) })
    await flushPromises()

    expect(api.get).toHaveBeenLastCalledWith('/payments/booking/b2')
  })

  it('emits close from both close buttons', async () => {
    const wrapper = mountModal({ isOpen: true, booking: booking() })

    await wrapper.find('button[aria-label="Lukk"]').trigger('click')
    await wrapper.find('button[aria-label="Lukk modal"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('is a labelled modal dialog that closes on Escape', () => {
    const wrapper = mountModal({ isOpen: true, booking: booking() })
    const dialog = wrapper.find('dialog')

    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(wrapper.find(`#${dialog.attributes('aria-labelledby')}`).text()).toBe('Bestillingsdetaljer')
    expect(wrapper.find('dl').findAll('dt').map((dt) => dt.text())).toContain('Kunde')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })
})
