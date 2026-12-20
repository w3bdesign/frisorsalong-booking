<template>
  <div class="max-w-lg mx-auto">
    <h1 class="heading-1 text-gradient text-center py-6">Betaling</h1>

    <!-- Result of a finished payment, shown even after the pending booking is cleared -->
    <PaymentResult v-if="payment && !isInFlight" :payment="payment" @retry="retry" />

    <div v-else-if="!pendingBooking" class="card text-center py-12">
      <p class="text-gray-600 mb-6">Ingen aktiv bestilling funnet</p>
      <button @click="$router.push('/')" class="btn-secondary">Tilbake til tjenester</button>
    </div>

    <div v-else class="card bg-linear-to-br from-white to-gray-50 space-y-8">
      <div class="text-center">
        <p class="text-gray-600 mb-2">{{ selectedService?.name }}</p>
        <div class="text-5xl font-bold text-gradient mb-4" data-test="amount">
          {{ formatPrice(selectedService?.price) }}
        </div>
        <p class="text-gray-600">Klar for betaling, {{ pendingBooking.firstName }}</p>
      </div>

      <button
        @click="pay"
        :disabled="isProcessing"
        class="w-full btn-primary text-lg py-6"
        data-test="pay"
      >
        <span v-if="isProcessing" class="flex items-center justify-center" role="status">
          <svg
            class="animate-spin h-5 w-5 mr-3"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          Behandler betaling...
        </span>
        <span v-else>Betal nå</span>
      </button>

      <p
        v-if="error"
        class="p-4 bg-red-50 border border-red-100 rounded-xl text-red-600 text-center"
        role="alert"
      >
        {{ error }}
      </p>

      <p class="text-center text-sm text-gray-500">
        Testmodus: ingen ekte betaling. Telefonnummer som slutter på 00000000 blir avvist.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useBookingStore } from '../stores/booking'
import { useServicesStore } from '../stores/services'
import { usePaymentStore } from '../stores/payment'
import { formatPrice } from '../format'
import PaymentResult from './PaymentResult.vue'

const bookingStore = useBookingStore()
const servicesStore = useServicesStore()
const paymentStore = usePaymentStore()

const { pendingBooking } = storeToRefs(bookingStore)
const { selectedService } = storeToRefs(servicesStore)
const { payment, isProcessing, isInFlight, error } = storeToRefs(paymentStore)

// A finished payment from an earlier visit should not hide a new booking.
onMounted(() => {
  if (pendingBooking.value) paymentStore.reset()
})

const pay = async () => {
  if (!pendingBooking.value || isProcessing.value) return
  await paymentStore.startPayment({ ...pendingBooking.value })
  if (paymentStore.isPaid) bookingStore.clearBooking()
}

// After a decline the details are still pending, so the customer can try again.
const retry = () => {
  paymentStore.reset()
}
</script>
