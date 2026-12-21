<template>
  <div class="max-w-lg mx-auto">
    <h1 class="heading-1 text-gradient text-center py-6">Din plass i køen</h1>

    <div v-if="error && !ticket" class="card text-center py-12" role="alert">
      <p class="text-gray-600 mb-6">{{ error }}</p>
      <button @click="$router.push('/')" class="btn-secondary">Tilbake til forsiden</button>
    </div>

    <output v-else-if="!ticket" class="block card text-center py-12">
      <p class="text-gray-600">Henter plassen din...</p>
    </output>

    <section
      v-else-if="ticket.position !== null"
      class="card bg-linear-to-br from-white to-gray-50 text-center space-y-6"
      aria-labelledby="queue-position-label"
    >
      <p class="text-gray-600">
        Hei {{ ticket.firstName }}! Du står i køen for {{ ticket.serviceName }}.
      </p>
      <!-- Announced when the position or wait changes while the page is open. -->
      <div aria-live="polite">
        <p id="queue-position-label" class="text-lg text-gray-700">Du er nummer</p>
        <p class="text-7xl font-bold text-gradient my-2" data-test="position">{{ ticket.position }}</p>
        <p class="text-xl font-medium text-gray-900" data-test="wait">{{ waitText(ticket) }}</p>
      </div>
      <p class="text-gray-600">
        Du betaler i salongen når det er din tur. Siden oppdaterer seg selv, så du kan la den
        stå åpen.
      </p>
      <button @click="$router.push('/')" class="btn-secondary">Tilbake til forsiden</button>
    </section>

    <div v-else class="card text-center py-12 space-y-4" data-test="left-queue">
      <h2 class="text-2xl font-bold text-gray-900">{{ leftQueue(ticket).title }}</h2>
      <p class="text-gray-600">{{ leftQueue(ticket).text }}</p>
      <button @click="$router.push('/')" class="btn-secondary">Tilbake til forsiden</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useQueueStore, type QueueTicket } from '../stores/queue'

/** How often the page asks for the customer's current place while they wait. */
const REFRESH_MS = 15_000

const route = useRoute()
const queueStore = useQueueStore()
const { ticket, error } = storeToRefs(queueStore)

const ticketId = String(route.params.id)

const waitText = ({ estimatedWaitingTime }: QueueTicket): string =>
  estimatedWaitingTime ? `Ca. ${estimatedWaitingTime} min ventetid` : 'Det er din tur nå'

const LEFT_QUEUE: Readonly<Partial<Record<string, { title: string; text: string }>>> = {
  completed: { title: 'Takk for besøket!', text: 'Vi håper du ble fornøyd.' },
  cancelled: {
    title: 'Plassen din er kansellert',
    text: 'Snakk med oss i salongen hvis dette er feil.',
  },
  no_show: {
    title: 'Du er ikke lenger i køen',
    text: 'Vi fant deg ikke da det var din tur. Snakk med oss i salongen.',
  },
}
const NOT_IN_TODAYS_QUEUE = {
  title: 'Du er ikke i dagens kø',
  text: 'Spør oss i salongen hvis du lurer på noe.',
}
const leftQueue = ({ status }: QueueTicket) => LEFT_QUEUE[status] ?? NOT_IN_TODAYS_QUEUE

let timer: ReturnType<typeof setInterval> | undefined

const stopRefreshing = (): void => {
  clearInterval(timer)
  timer = undefined
}

const refresh = async (): Promise<void> => {
  await queueStore.fetchTicket(ticketId)
  // Nothing changes once the customer has left the queue.
  if (ticket.value?.position === null) stopRefreshing()
}

onMounted(() => {
  // The ticket from joining may belong to another booking; always load this one.
  if (ticket.value?.id !== ticketId) ticket.value = null
  void refresh()
  timer = setInterval(() => void refresh(), REFRESH_MS)
})

onUnmounted(stopRefreshing)
</script>
