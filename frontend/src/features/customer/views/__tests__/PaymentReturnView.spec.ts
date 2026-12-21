import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import PaymentReturnView from '../PaymentReturnView.vue'
import { usePaymentStore, type PaymentResponse } from '../../stores/payment'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const route = { query: {} as Record<string, unknown> }
vi.mock('vue-router', () => ({ useRoute: () => route }))

const payment = (status: PaymentResponse['status']): PaymentResponse => ({
  id: 'payment-1',
  status,
  amount: 299,
  currency: 'NOK',
  provider: 'fake',
  failureReason: null,
  booking: { id: 'b1', status: 'confirmed', serviceName: 'Standard Klipp', firstName: 'Kari' },
})

function mountView() {
  const pinia = createTestingPinia({ createSpy: vi.fn })
  const store = usePaymentStore(pinia)
  const push = vi.fn()
  const wrapper = mount(PaymentReturnView, {
    global: { plugins: [pinia], mocks: { $router: { push } } },
  })
  return { wrapper, store, push }
}

describe('PaymentReturnView', () => {
  beforeEach(() => {
    route.query = {}
  })

  it('explains when there is no payment id', async () => {
    const { wrapper, store, push } = mountView()

    expect(store.waitForPayment).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Fant ingen betaling å vise.')
    await wrapper.find('button').trigger('click')
    expect(push).toHaveBeenCalledWith('/')
  })

  it('ignores a non-string payment id', () => {
    route.query = { paymentId: ['a', 'b'] }
    const { store } = mountView()
    expect(store.waitForPayment).not.toHaveBeenCalled()
  })

  it('polls the payment and shows progress while it is in flight', async () => {
    route.query = { paymentId: 'payment-1' }
    const { wrapper, store } = mountView()

    expect(store.reset).toHaveBeenCalled()
    expect(store.waitForPayment).toHaveBeenCalledWith('payment-1')
    expect(wrapper.text()).toContain('Bekrefter betalingen')

    store.payment = payment('pending')
    ;(store as unknown as { isInFlight: boolean }).isInFlight = true
    await flushPromises()
    expect(wrapper.text()).toContain('Bekrefter betalingen')
  })

  it('shows the result once settled, and retry goes back to booking', async () => {
    route.query = { paymentId: 'payment-1' }
    const { wrapper, store, push } = mountView()

    store.payment = payment('failed')
    ;(store as unknown as { isInFlight: boolean }).isInFlight = false
    await flushPromises()

    expect(wrapper.text()).toContain('Betalingen ble avvist')
    await wrapper.find('button.btn-primary').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'booking' })
  })

  it('shows the error when the payment cannot be loaded', async () => {
    route.query = { paymentId: 'payment-1' }
    const { wrapper, store } = mountView()

    store.error = 'Fant ikke betalingen.'
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('Fant ikke betalingen.')
  })
})
