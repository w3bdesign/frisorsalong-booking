import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '@/lib/api'
import { SHOP_CODE } from '@/lib/env'
import type { Weekday } from '@/lib/weekdays'
import type { NextOpening } from '../opening'

export interface DayHours {
  open: string
  close: string
}

/** From `GET /api/shop/status`: whether customers can join the queue now. */
export interface ShopStatus {
  shopName: string
  /** Who customers ask about their personal data; may be empty. */
  privacyContact: string
  openingHours: Record<Weekday, DayHours | null>
  isOpen: boolean
  acceptsWalkIns: boolean
  closesAt: string | null
  joinUntil: string | null
  nextOpening: NextOpening | null
}

export const useShopStatusStore = defineStore('shopStatus', () => {
  const status = ref<ShopStatus | null>(null)

  /**
   * Loads the opening status. A failure leaves the last known status (or none):
   * the form then stays usable, and the server still refuses walk-ins when closed.
   */
  const fetchStatus = async (): Promise<void> => {
    try {
      const response = await api.get<ShopStatus>('/shop/status', { headers: { 'X-Shop-Code': SHOP_CODE } })
      status.value = response.data
    } catch {
      // Keep whatever we had; see above.
    }
  }

  return { status, fetchStatus }
})
