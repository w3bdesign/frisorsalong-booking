import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import PaymentForm from '../PaymentForm.vue'
import { useBookingStore } from '../../stores/booking'
import { useServicesStore, type Service } from '../../stores/services'
import { usePaymentStore, type PaymentResponse } from '../../stores/payment'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const service: Service = {
  id: 'service-1',
  name: 'Standard Klipp',
  description: '',
  duration: 20,
  price: '299.00',
  isActive: true,
  createdAt: '',
  updatedAt: '',
}

const payment = (status: PaymentResponse['status']): PaymentResponse => ({
  id: 'payment-1',
  status,
  amount: 299,
  currency: 'NOK',
  provider: 'fake',
  failureReason: status === 'failed' ? 'Betalingen ble avvist (testmodus)' : null,
  booking: { id: 'b1', status: 'confirmed', serviceName: 'Standard Klipp', firstName: 'Kari' },
})

function mountForm(options: { pending?: boolean } = {}) {
  const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false })
  const bookingStore = useBookingStore(pinia)
  const servicesStore = useServicesStore(pinia)
  const paymentStore = usePaymentStore(pinia)
  servicesStore.selectedService = service
  if (options.pending !== false) {
    bookingStore.pendingBooking = { serviceId: 'service-1', firstName: 'Kari' }
  }
  const push = vi.fn()
  const wrapper = mount(PaymentForm, {
    global: { plugins: [pinia], mocks: { $router: { push } } },
  })
  return { wrapper, bookingStore, paymentStore, push }
}

describe('PaymentForm', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks the customer to start over when nothing is pending', async () => {
    const { wrapper, push } = mountForm({ pending: false })

    expect(wrapper.text()).toContain('Ingen aktiv bestilling funnet')
    await wrapper.find('button').trigger('click')
    expect(push).toHaveBeenCalledWith('/')
  })

  it('shows the amount, the customer and the test-mode hint', () => {
    const { wrapper } = mountForm()

    expect(wrapper.find('[data-test="amount"]').text()).toContain('299')
    expect(wrapper.text()).toContain('Kari')
    expect(wrapper.text()).toContain('Testmodus')
  })

  it('pays and shows the success screen', async () => {
    const { wrapper, paymentStore, bookingStore } = mountForm()
    vi.mocked(paymentStore.startPayment).mockImplementation(() => {
      paymentStore.payment = payment('captured')
      return Promise.resolve()
    })

    await wrapper.find('[data-test="pay"]').trigger('click')
    await flushPromises()

    expect(paymentStore.startPayment).toHaveBeenCalledWith({
      serviceId: 'service-1',
      firstName: 'Kari',
    })
    expect(bookingStore.clearBooking).toHaveBeenCalled()
    expect(wrapper.text()).toContain('Betaling vellykket!')
  })

  it('keeps the booking after a decline so the customer can retry', async () => {
    const { wrapper, paymentStore, bookingStore } = mountForm()
    vi.mocked(paymentStore.startPayment).mockImplementation(() => {
      paymentStore.payment = payment('failed')
      return Promise.resolve()
    })

    await wrapper.find('[data-test="pay"]').trigger('click')
    await flushPromises()

    expect(bookingStore.clearBooking).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Betalingen ble avvist')

    await wrapper.find('button.btn-primary').trigger('click')
    expect(paymentStore.reset).toHaveBeenCalled()
    await flushPromises()
    expect(wrapper.find('[data-test="pay"]').exists()).toBe(true)
  })

  it('shows a spinner and blocks double payment while processing', async () => {
    const { wrapper, paymentStore } = mountForm()
    paymentStore.isProcessing = true
    await flushPromises()

    const button = wrapper.find('[data-test="pay"]')
    expect(button.text()).toContain('Behandler betaling')
    expect(button.attributes('disabled')).toBeDefined()

    await (wrapper.vm as unknown as { pay: () => Promise<void> }).pay()
    expect(paymentStore.startPayment).not.toHaveBeenCalled()
  })

  it('shows an error from the store', async () => {
    const { wrapper, paymentStore } = mountForm()
    paymentStore.error = 'Kunne ikke starte betalingen. Prøv igjen.'
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('Kunne ikke starte betalingen')
  })

  it('clears an old payment result when a new booking is pending', () => {
    const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false })
    useBookingStore(pinia).pendingBooking = { serviceId: 'service-1', firstName: 'Kari' }
    const paymentStore = usePaymentStore(pinia)
    paymentStore.payment = payment('captured')

    mount(PaymentForm, { global: { plugins: [pinia] } })

    expect(paymentStore.reset).toHaveBeenCalled()
    expect(paymentStore.payment).toBeNull()
  })
})
