<template>
  <div class="max-w-lg mx-auto">
    <h1 class="heading-1 text-gradient text-center py-6">Betaling</h1>

    <div v-if="!paymentId || (error && !payment)" class="card text-center py-12" role="alert">
      <p class="text-gray-600 mb-6">{{ error ?? 'Fant ingen betaling å vise.' }}</p>
      <button @click="$router.push('/')" class="btn-secondary">Tilbake til forsiden</button>
    </div>

    <div v-else-if="!payment || isInFlight" class="card text-center py-12" role="status">
      <p class="text-gray-600">Bekrefter betalingen...</p>
    </div>

    <PaymentResult v-else :payment="payment" @retry="$router.push({ name: 'booking' })" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { usePaymentStore } from '../stores/payment'
import PaymentResult from '../components/PaymentResult.vue'

/**
 * Landing page for redirect-based providers (Stripe Checkout, Vipps): the
 * provider sends the customer back here with ?paymentId=..., and we poll the
 * backend until the payment settles.
 */
const route = useRoute()
const paymentStore = usePaymentStore()
const { payment, isInFlight, error } = storeToRefs(paymentStore)

const paymentId = computed(() =>
  typeof route.query.paymentId === 'string' ? route.query.paymentId : null,
)

onMounted(() => {
  paymentStore.reset()
  if (paymentId.value) void paymentStore.waitForPayment(paymentId.value)
})
</script>
