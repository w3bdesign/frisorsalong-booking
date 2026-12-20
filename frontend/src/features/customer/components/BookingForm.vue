<template>
  <div class="max-w-lg mx-auto">
    <h1 class="heading-1 text-gradient text-center py-6">Reserver time</h1>

    <div v-if="!selectedService" class="card text-center py-12">
      <p class="text-gray-600 mb-6">Vennligst velg en tjeneste først</p>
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
              {{ displayStore.activeEmployees.length }} frisører på jobb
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
            class="input text-lg"
          />
        </div>
      </div>

      <!-- Submit Button -->
      <button type="submit" :disabled="!firstName" class="btn-primary w-full text-lg">
        Fortsett til betaling
      </button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useServicesStore } from '../stores/services'
import { useBookingStore } from '../stores/booking'
import { useDisplayStore } from '../stores/display'

const router = useRouter()
const servicesStore = useServicesStore()
const bookingStore = useBookingStore()
const displayStore = useDisplayStore()

const { selectedService } = storeToRefs(servicesStore)

// Form data
const firstName = ref('')
const phoneNumber = ref('')

// Calculate wait time based on queue and selected service
const calculateWaitTime = computed(() => {
  if (!selectedService.value || !displayStore.waitingSlots.length) return 0

  // Base wait time from current queue
  const queueWaitTime = displayStore.waitingSlots.reduce((total, slot) => {
    return total + (slot.estimatedTime || 0)
  }, 0)

  // Add selected service duration
  return queueWaitTime + selectedService.value.duration
})

const handleSubmit = async () => {
  if (!selectedService.value || !firstName.value) return

  // Set pending booking and navigate to payment
  bookingStore.setPendingBooking({
    serviceId: selectedService.value.id,
    firstName: firstName.value,
    phoneNumber: phoneNumber.value || undefined,
  })

  // Navigate to payment page
  void router.push({ name: 'payment' })
}
</script>
