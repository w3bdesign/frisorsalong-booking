<template>
  <div class="card bg-linear-to-br from-white to-gray-50 space-y-6 text-center">
    <template v-if="payment.status === 'captured'">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="h-20 w-20 mx-auto text-green-500"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      <div>
        <h2 class="text-2xl font-bold text-gray-900 mb-2">Betaling vellykket!</h2>
        <p class="text-gray-600">
          {{ payment.booking.serviceName }} er bekreftet. Du står nå i køen.
        </p>
        <p class="text-xl font-medium text-primary-600 mt-2">{{ payment.booking.firstName }}</p>
        <p class="text-gray-500 mt-1">{{ formatPrice(payment.amount) }}</p>
      </div>
      <button @click="$router.push('/')" class="btn-secondary">Tilbake til forsiden</button>
    </template>

    <template v-else>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="h-20 w-20 mx-auto text-red-500"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      <div role="alert">
        <h2 class="text-2xl font-bold text-gray-900 mb-2">{{ failureTitle }}</h2>
        <p class="text-gray-600">
          {{ payment.failureReason ?? 'Betalingen ble ikke fullført.' }}
        </p>
        <p class="text-gray-500 mt-1">Ingen time er reservert.</p>
      </div>
      <div class="flex flex-col sm:flex-row gap-3 justify-center">
        <button @click="$emit('retry')" class="btn-primary">Prøv igjen</button>
        <button @click="$router.push('/')" class="btn-secondary">Tilbake til forsiden</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PaymentResponse } from '../stores/payment'
import { formatPrice } from '../format'

const props = defineProps<{ payment: PaymentResponse }>()
defineEmits<{ retry: [] }>()

const failureTitle = computed(() =>
  props.payment.status === 'refunded' ? 'Betalingen er refundert' : 'Betalingen ble avvist',
)
</script>
