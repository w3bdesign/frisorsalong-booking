import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import PaymentResult from '../PaymentResult.vue'
import type { PaymentResponse } from '../../stores/payment'

const payment = (overrides: Partial<PaymentResponse>): PaymentResponse => ({
  id: 'payment-1',
  status: 'captured',
  amount: 299,
  currency: 'NOK',
  provider: 'fake',
  failureReason: null,
  booking: { id: 'b1', status: 'confirmed', serviceName: 'Standard Klipp', firstName: 'Kari' },
  ...overrides,
})

function mountResult(overrides: Partial<PaymentResponse>) {
  const push = vi.fn()
  const wrapper = mount(PaymentResult, {
    props: { payment: payment(overrides) },
    global: { mocks: { $router: { push } } },
  })
  return { wrapper, push }
}

describe('PaymentResult', () => {
  it('confirms a captured payment', async () => {
    const { wrapper, push } = mountResult({})

    expect(wrapper.text()).toContain('Betaling vellykket!')
    expect(wrapper.text()).toContain('Standard Klipp er bekreftet')
    expect(wrapper.text()).toContain('Kari')

    await wrapper.find('button').trigger('click')
    expect(push).toHaveBeenCalledWith('/')
  })

  it('explains a declined payment and offers a retry', async () => {
    const { wrapper, push } = mountResult({ status: 'failed', failureReason: 'Kortet ble avvist' })

    expect(wrapper.text()).toContain('Betalingen ble avvist')
    expect(wrapper.text()).toContain('Kortet ble avvist')
    expect(wrapper.text()).toContain('Ingen time er reservert')

    const [retry, home] = wrapper.findAll('button')
    await retry.trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
    await home.trigger('click')
    expect(push).toHaveBeenCalledWith('/')
  })

  it('uses a generic reason when none is given', () => {
    const { wrapper } = mountResult({ status: 'cancelled' })
    expect(wrapper.text()).toContain('Betalingen ble ikke fullført.')
  })

  it('says when a payment was refunded', () => {
    const { wrapper } = mountResult({ status: 'refunded' })
    expect(wrapper.text()).toContain('Betalingen er refundert')
  })
})
