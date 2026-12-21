import api from '@/lib/api'

/** How walk-ins pay: at the counter (join the queue for free) or online first. */
export type PaymentMode = 'in_salon' | 'online'

let paymentMode: Promise<PaymentMode> | null = null

/**
 * The salon's payment mode from `GET /api/config`, fetched once per page load.
 * A failed request is not cached, so the next call tries again.
 */
export function getPaymentMode(): Promise<PaymentMode> {
  paymentMode ??= api
    .get<{ paymentMode: PaymentMode }>('/config')
    .then((response) => response.data.paymentMode)
    .catch((err: unknown) => {
      paymentMode = null
      throw err
    })
  return paymentMode
}

/** Forgets the cached mode (tests). */
export function resetAppConfig(): void {
  paymentMode = null
}
