<template>
  <section class="card text-center space-y-2 border-2 border-amber-200 bg-amber-50" aria-labelledby="closed-notice-title">
    <h2 id="closed-notice-title" class="text-xl font-bold text-gray-900">{{ title }}</h2>
    <p class="text-gray-700">{{ text }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { describeNextOpening } from '../opening'
import type { ShopStatus } from '../stores/shop-status'

/** Shown instead of the booking form when the salon does not take walk-ins now. */
const props = defineProps<{ status: ShopStatus }>()

const title = computed(() => (props.status.isOpen ? 'Køen er stengt for i dag' : 'Salongen er stengt nå'))

const text = computed(() => {
  const { isOpen, nextOpening } = props.status
  if (isOpen) return 'Vi tar ikke imot flere i køen i dag. Velkommen tilbake en annen dag!'
  if (nextOpening) return `Vi åpner ${describeNextOpening(nextOpening)}. Velkommen da!`
  return 'Se oppslag i salongen for når vi åpner igjen.'
})
</script>
