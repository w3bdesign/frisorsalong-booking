<template>
  <div class="max-w-lg mx-auto">
    <h1 class="heading-1 text-gradient text-center py-6">Reserver time</h1>

    <div v-if="!selectedService" class="card text-center py-12">
      <p class="text-gray-600 mb-6">Vennligst velg en tjeneste først</p>
      <button @click="$router.push('/')" class="btn-secondary">Se tjenester</button>
    </div>

    <div v-else-if="shopStatus && !shopStatus.acceptsWalkIns" class="space-y-6 text-center">
      <ClosedNotice :status="shopStatus" />
      <button @click="$router.push('/')" class="btn-secondary">Se tjenester</button>
    </div>

    <form v-else @submit.prevent="handleSubmit" class="space-y-8">
      <!-- Service Summary -->
      <div class="card bg-linear-to-br from-white to-gray-50">
        <h2 class="text-lg font-medium text-gray-800 mb-4">Valgt tjeneste</h2>
        <div class="flex justify-between items-start">
          <div>
            <p class="text-xl font-bold text-gray-900">{{ selectedService.name }}</p>
            <p class="text-gray-600 mt-1">Varighet: {{ selectedService.duration }} minutter</p>
          </div>
          <p class="text-xl font-bold text-gradient">
            {{
              new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK' }).format(
                parseFloat(selectedService.price),
              )
            }}
          </p>
        </div>
      </div>

      <!-- Queue Status -->
      <div class="card">
        <h2 class="text-lg font-medium text-gray-800 mb-4">Ventetid</h2>
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xl font-bold text-gray-900">{{ calculateWaitTime }} minutter</p>
              <p class="text-gray-600 mt-1">{{ displayStore.waitingCount ?? 0 }} personer venter</p>
            </div>
            <div class="text-sm text-gray-500">
              {{ staffOnDuty(displayStore.activeEmployees.length) }}
            </div>
          </div>
        </div>
      </div>

      <!-- Customer Info -->
      <div class="card space-y-6">
        <div>
          <label for="booking-first-name" class="block text-lg font-medium text-gray-800 mb-4">
            Ditt navn
          </label>
          <input
            id="booking-first-name"
            type="text"
            v-model="firstName"
            required
            autocomplete="given-name"
            placeholder="Fornavn"
            class="input text-lg"
          />
        </div>

        <div>
          <label for="booking-phone" class="block text-lg font-medium text-gray-800 mb-4">
            Ditt telefonnummer (valgfritt)
          </label>
          <input
            id="booking-phone"
            type="tel"
            autocomplete="tel"
            v-model="phoneNumber"
            placeholder="+47 XXX XX XXX"
            aria-describedby="booking-privacy"
            class="input text-lg"
          />
          <p id="booking-privacy" class="mt-2 text-sm text-gray-600">
            Vi bruker navnet og nummeret bare til køen. Etter 30 dager slettes de.
            <router-link to="/personvern" class="text-primary-700 underline">Les mer om personvern</router-link>
          </p>
        </div>
      </div>

      <p v-if="paymentMode === 'in_salon'" class="text-center text-gray-600">
        Du betaler i salongen når det er din tur.
      </p>
      <p v-if="submitError" role="alert" class="text-center text-red-700">{{ submitError }}</p>

      <!-- Submit Button -->
      <button type="submit" :disabled="!firstName || queueStore.isJoining" class="btn-primary w-full text-lg">
        {{ submitLabel }}
      </button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { staffOnDuty } from '../format'
import { ref, computed, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useServicesStore } from '../stores/services'
import { useBookingStore } from '../stores/booking'
import { useDisplayStore } from '../stores/display'
import { useQueueStore } from '../stores/queue'
import { useShopStatusStore } from '../stores/shop-status'
import ClosedNotice from './ClosedNotice.vue'
import { getPaymentMode, type PaymentMode } from '@/lib/app-config'
import { extractErrorMessage } from '@/lib/errors'

const router = useRouter()
const servicesStore = useServicesStore()
const bookingStore = useBookingStore()
const displayStore = useDisplayStore()
const queueStore = useQueueStore()
const shopStatusStore = useShopStatusStore()
const { status: shopStatus } = storeToRefs(shopStatusStore)

const { selectedService } = storeToRefs(servicesStore)

// Form data
const firstName = ref('')
const phoneNumber = ref('')

// The same estimate the front page and the TV show: the wait for someone joining now.
const calculateWaitTime = computed(() => displayStore.estimatedWaitForNewCustomer ?? 0)

// How walk-ins pay decides what the button does; null until the API has answered.
const paymentMode = ref<PaymentMode | null>(null)
const submitError = ref<string | null>(null)

const submitLabel = computed(() => {
  if (queueStore.isJoining) return 'Setter deg i køen...'
  if (paymentMode.value === 'in_salon') return 'Still meg i køen'
  if (paymentMode.value === 'online') return 'Fortsett til betaling'
  return 'Fortsett'
})

onMounted(() => {
  void shopStatusStore.fetchStatus()
  // A failure here is retried on submit.
  getPaymentMode().then(
    (mode) => {
      paymentMode.value = mode
    },
    () => undefined,
  )
})

const handleSubmit = async () => {
  if (!selectedService.value || !firstName.value) return
  submitError.value = null

  const details = {
    serviceId: selectedService.value.id,
    firstName: firstName.value,
    phoneNumber: phoneNumber.value || undefined,
  }

  let mode: PaymentMode
  try {
    mode = await getPaymentMode()
  } catch (err) {
    submitError.value = extractErrorMessage(err, 'Fikk ikke kontakt med salongen. Prøv igjen.')
    return
  }
  paymentMode.value = mode

  if (mode === 'online') {
    // Pay online first; the payment page creates the booking.
    bookingStore.setPendingBooking(details)
    void router.push({ name: 'payment' })
    return
  }

  // Pay at the counter: join the queue now and show the customer's place.
  const ticket = await queueStore.joinQueue(details)
  if (ticket) {
    void router.push({ name: 'queue-ticket', params: { id: ticket.id } })
  } else {
    submitError.value = queueStore.error
  }
}
</script>
