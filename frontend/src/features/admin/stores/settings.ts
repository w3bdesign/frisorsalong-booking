import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '@/lib/api'
import { extractErrorMessage } from '@/lib/errors'
import type { Weekday } from '@/lib/weekdays'

export interface DayHours {
  open: string
  close: string
}

/** The salon's settings (`GET/PUT /api/shop/settings`, admin only). */
export interface ShopSettings {
  shopName: string
  dailyBookingLimit: number
  lastJoinMinutesBeforeClose: number
  /** null = closed that weekday */
  openingHours: Record<Weekday, DayHours | null>
  /** YYYY-MM-DD */
  closedDates: string[]
  /** Shown on the public privacy page; empty = "Spør i salongen" */
  privacyContact: string
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<ShopSettings | null>(null)
  const loading = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)

  const fetchSettings = async (): Promise<void> => {
    loading.value = true
    error.value = null
    try {
      settings.value = (await api.get<ShopSettings>('/shop/settings')).data
    } catch (err) {
      error.value = extractErrorMessage(err, 'Kunne ikke hente innstillingene')
    } finally {
      loading.value = false
    }
  }

  /** Saves everything at once; returns what the server stored, or null when it refused. */
  const saveSettings = async (next: ShopSettings): Promise<ShopSettings | null> => {
    saving.value = true
    error.value = null
    try {
      const saved = (await api.put<ShopSettings>('/shop/settings', next)).data
      settings.value = saved
      return saved
    } catch (err) {
      error.value = extractErrorMessage(err, 'Kunne ikke lagre innstillingene')
      return null
    } finally {
      saving.value = false
    }
  }

  return { settings, loading, saving, error, fetchSettings, saveSettings }
})
