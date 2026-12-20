import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import api from '@/lib/api'
import { SHOP_CODE } from '@/lib/env'
import { extractErrorMessage } from '@/lib/errors'

export type PaymentStatus =
  | 'pending'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'cancelled'
  | 'refunded'

export interface PaymentResponse {
  id: string
  status: PaymentStatus
  amount: number
  currency: string
  provider: string
  failureReason: string | null
  redirectUrl?: string
  booking: {
    id: string
    status: string
    serviceName: string
    firstName: string
  }
}

export interface StartPaymentParams {
  serviceId: string
  firstName: string
  phoneNumber?: string
}

const IN_FLIGHT: readonly PaymentStatus[] = ['pending', 'authorized']

/** Redirects the browser; a separate function so tests can replace it. */
export const navigation = {
  assign: (url: string): void => window.location.assign(url),
}

export const usePaymentStore = defineStore('payment', () => {
  const payment = ref<PaymentResponse | null>(null)
  const isProcessing = ref(false)
  const error = ref<string | null>(null)

  const isPaid = computed(() => payment.value?.status === 'captured')
  const isFailed = computed(
    () => payment.value?.status === 'failed' || payment.value?.status === 'cancelled',
  )
  const isInFlight = computed(
    () => payment.value !== null && IN_FLIGHT.includes(payment.value.status),
  )

  /**
   * Starts an online payment for a walk-in booking. The fake provider answers
   * at once; a redirect provider (Stripe, Vipps) sends the customer away and
   * back to /payment/return.
   */
  const startPayment = async (params: StartPaymentParams): Promise<void> => {
    isProcessing.value = true
    error.value = null
    try {
      const response = await api.post<PaymentResponse>('/payments', params, {
        headers: { 'X-Shop-Code': SHOP_CODE },
      })
      payment.value = response.data
      if (response.data.redirectUrl) {
        navigation.assign(response.data.redirectUrl)
      }
    } catch (err) {
      error.value = extractErrorMessage(err, 'Kunne ikke starte betalingen. Prøv igjen.')
    } finally {
      isProcessing.value = false
    }
  }

  const fetchPayment = async (id: string): Promise<void> => {
    try {
      const response = await api.get<PaymentResponse>(`/payments/${id}`)
      payment.value = response.data
      error.value = null
    } catch (err) {
      error.value = extractErrorMessage(err, 'Fant ikke betalingen.')
    }
  }

  /** Polls until the payment settles, an error occurs, or attempts run out. */
  const waitForPayment = async (
    id: string,
    { intervalMs = 2000, maxAttempts = 15 } = {},
  ): Promise<void> => {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      await fetchPayment(id)
      if (error.value || !isInFlight.value) return
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs))
      }
    }
  }

  const reset = (): void => {
    payment.value = null
    error.value = null
    isProcessing.value = false
  }

  return {
    payment,
    isProcessing,
    error,
    isPaid,
    isFailed,
    isInFlight,
    startPayment,
    fetchPayment,
    waitForPayment,
    reset,
  }
})
