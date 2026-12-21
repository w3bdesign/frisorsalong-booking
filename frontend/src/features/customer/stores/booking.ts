import { defineStore } from 'pinia'
import { ref } from 'vue'

/** Customer details collected on the booking form, waiting to be paid for. */
export interface PendingBooking {
  serviceId: string
  firstName: string
  phoneNumber?: string
}

export const useBookingStore = defineStore('booking', () => {
  const pendingBooking = ref<PendingBooking | null>(null)

  const setPendingBooking = (booking: PendingBooking): void => {
    pendingBooking.value = booking
  }

  const clearBooking = (): void => {
    pendingBooking.value = null
  }

  return {
    pendingBooking,
    setPendingBooking,
    clearBooking,
  }
})
