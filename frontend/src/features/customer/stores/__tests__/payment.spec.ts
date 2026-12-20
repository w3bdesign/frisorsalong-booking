import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import api from '@/lib/api'
import { navigation, usePaymentStore, type PaymentResponse } from '../payment'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const mockGet = vi.mocked(api.get)
const mockPost = vi.mocked(api.post)

const makePayment = (overrides: Partial<PaymentResponse> = {}): PaymentResponse => ({
  id: 'payment-1',
  status: 'captured',
  amount: 299,
  currency: 'NOK',
  provider: 'fake',
  failureReason: null,
  booking: { id: 'booking-1', status: 'confirmed', serviceName: 'Standard Klipp', firstName: 'Kari' },
  ...overrides,
})

const apiError = (status: number, message?: string) =>
  new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    data: message ? { message } : {},
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

describe('Payment Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('startPayment', () => {
    const params = { serviceId: 'service-1', firstName: 'Kari' }

    it('posts the booking details with the shop code and stores the result', async () => {
      mockPost.mockResolvedValue({ data: makePayment() })
      const store = usePaymentStore()

      await store.startPayment(params)

      expect(mockPost).toHaveBeenCalledWith('/payments', params, {
        headers: { 'X-Shop-Code': 'SHOP123' },
      })
      expect(store.isPaid).toBe(true)
      expect(store.isFailed).toBe(false)
      expect(store.isInFlight).toBe(false)
      expect(store.isProcessing).toBe(false)
    })

    it('marks a declined payment as failed', async () => {
      mockPost.mockResolvedValue({
        data: makePayment({ status: 'failed', failureReason: 'Avvist' }),
      })
      const store = usePaymentStore()

      await store.startPayment(params)

      expect(store.isFailed).toBe(true)
      expect(store.isPaid).toBe(false)
    })

    it('treats a cancelled payment as failed', async () => {
      mockPost.mockResolvedValue({ data: makePayment({ status: 'cancelled' }) })
      const store = usePaymentStore()

      await store.startPayment(params)

      expect(store.isFailed).toBe(true)
    })

    it('sends the customer to the provider when it asks for a redirect', async () => {
      const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => undefined)
      mockPost.mockResolvedValue({
        data: makePayment({ status: 'pending', redirectUrl: 'https://pay.example/checkout' }),
      })
      const store = usePaymentStore()

      await store.startPayment(params)

      expect(assign).toHaveBeenCalledWith('https://pay.example/checkout')
      expect(store.isInFlight).toBe(true)
    })

    it('shows the backend message on failure', async () => {
      mockPost.mockRejectedValue(apiError(400, 'Ugyldig tjeneste'))
      const store = usePaymentStore()

      await store.startPayment(params)

      expect(store.error).toBe('Ugyldig tjeneste')
      expect(store.payment).toBeNull()
      expect(store.isProcessing).toBe(false)
    })

    it('falls back to a Norwegian message on network errors', async () => {
      mockPost.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'))
      const store = usePaymentStore()

      await store.startPayment(params)

      expect(store.error).toBe('Kunne ikke starte betalingen. Prøv igjen.')
    })
  })

  describe('fetchPayment', () => {
    it('loads a payment and clears a previous error', async () => {
      mockGet.mockResolvedValue({ data: makePayment() })
      const store = usePaymentStore()
      store.error = 'old error'

      await store.fetchPayment('payment-1')

      expect(mockGet).toHaveBeenCalledWith('/payments/payment-1')
      expect(store.payment?.id).toBe('payment-1')
      expect(store.error).toBeNull()
    })

    it('reports a missing payment', async () => {
      mockGet.mockRejectedValue(apiError(404))
      const store = usePaymentStore()

      await store.fetchPayment('missing')

      expect(store.error).toBe('Fant ikke betalingen.')
    })
  })

  describe('waitForPayment', () => {
    it('polls until the payment settles', async () => {
      vi.useFakeTimers()
      mockGet
        .mockResolvedValueOnce({ data: makePayment({ status: 'pending' }) })
        .mockResolvedValueOnce({ data: makePayment({ status: 'captured' }) })
      const store = usePaymentStore()

      const done = store.waitForPayment('payment-1', { intervalMs: 1000 })
      await vi.advanceTimersByTimeAsync(1000)
      await done

      expect(mockGet).toHaveBeenCalledTimes(2)
      expect(store.isPaid).toBe(true)
    })

    it('stops on an error', async () => {
      mockGet.mockRejectedValue(apiError(404))
      const store = usePaymentStore()

      await store.waitForPayment('payment-1')

      expect(mockGet).toHaveBeenCalledTimes(1)
      expect(store.error).toBe('Fant ikke betalingen.')
    })

    it('gives up after the maximum number of attempts', async () => {
      vi.useFakeTimers()
      mockGet.mockResolvedValue({ data: makePayment({ status: 'authorized' }) })
      const store = usePaymentStore()

      const done = store.waitForPayment('payment-1', { intervalMs: 10, maxAttempts: 3 })
      await vi.advanceTimersByTimeAsync(100)
      await done

      expect(mockGet).toHaveBeenCalledTimes(3)
      expect(store.isInFlight).toBe(true)
    })
  })

  it('reset clears everything', async () => {
    mockPost.mockResolvedValue({ data: makePayment() })
    const store = usePaymentStore()
    await store.startPayment({ serviceId: '1', firstName: 'Kari' })
    store.error = 'x'

    store.reset()

    expect(store.payment).toBeNull()
    expect(store.error).toBeNull()
    expect(store.isProcessing).toBe(false)
  })

  it('navigation.assign delegates to window.location', () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })

    navigation.assign('https://pay.example')

    expect(assign).toHaveBeenCalledWith('https://pay.example')
    vi.unstubAllGlobals()
  })
})
