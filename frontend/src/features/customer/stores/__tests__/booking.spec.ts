import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useBookingStore } from '../booking'

describe('Booking Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('starts without a pending booking', () => {
    expect(useBookingStore().pendingBooking).toBeNull()
  })

  it('stores and clears the pending booking', () => {
    const store = useBookingStore()
    const booking = { serviceId: '1', firstName: 'Kari', phoneNumber: '912 34 567' }

    store.setPendingBooking(booking)
    expect(store.pendingBooking).toEqual(booking)

    store.clearBooking()
    expect(store.pendingBooking).toBeNull()
  })
})
