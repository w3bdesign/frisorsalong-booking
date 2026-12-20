<template>
  <main class="fixed inset-0 bg-[#0a0a0f] text-white overflow-y-auto">
    <div class="min-h-full flex flex-col items-center">
      <!-- Status Text -->
      <div class="text-center mt-12 mb-4">
        <div
          v-if="store.isLoading && store.hasAvailableSlot === null"
          class="text-8xl font-bold text-gray-400"
        >
          <svg
            class="animate-spin h-24 w-24 mx-auto mb-8"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              class="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              stroke-width="4"
            ></circle>
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
          Laster...
        </div>
        <h1
          v-else
          class="text-6xl sm:text-8xl font-bold"
          :class="store.hasAvailableSlot ? 'text-[#c2ff00]' : 'text-red-500'"
        >
          {{ store.hasAvailableSlot ? 'Ledig' : 'Opptatt' }}
        </h1>
        <h2 class="text-3xl text-white mt-10">Venteliste</h2>
      </div>

      <!-- Waiting List -->
      <div class="w-full max-w-6xl px-6 sm:px-16 mt-8 sm:mt-12 py-8">
        <div v-if="store.isLoading && !store.waitingSlots.length" class="text-center text-gray-400">
          <svg
            class="animate-spin h-12 w-12 mx-auto mb-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              class="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              stroke-width="4"
            ></circle>
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
          Laster...
        </div>
        <div v-else-if="store.error" class="text-center text-red-500">
          {{ store.error }}
        </div>
        <div v-else class="space-y-16">
          <div v-for="slot in store.waitingSlots" :key="slot.id" class="flex items-center">
            <div
              class="w-8 h-8 rounded-full mr-8 shrink-0 border-2"
              :class="[
                slot.assignedTo
                  ? `${store.employees.find((e) => e.id === slot.assignedTo)?.color} border-white/20`
                  : 'bg-[#c2ff00] border-[#c2ff00]',
              ]"
            ></div>
            <div
              class="h-px w-full relative"
              :class="slot.assignedTo ? 'bg-white/20' : 'bg-[#c2ff00]'"
            >
              <div v-if="slot.customerName" class="absolute -top-4 left-0 bg-[#0a0a0f] pr-6">
                <span class="text-xl font-medium">{{ slot.customerName }}</span>
                <span v-if="slot.estimatedTime !== undefined" class="text-gray-400 ml-4 text-lg">
                  {{ slot.estimatedTime }} min
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Active Employees -->
      <div class="w-full bg-linear-to-t from-[#0a0a0f] via-[#0a0a0f] to-transparent pt-8 pb-8">
        <div class="max-w-6xl mx-auto px-6 sm:px-16">
          <div class="flex items-center justify-between mb-6">
            <div class="flex flex-wrap items-center gap-x-8 gap-y-4">
              <div class="flex items-center gap-3 shrink-0">
                <div
                  v-if="store.hasAvailableSlot !== null"
                  class="w-2.5 h-2.5 shrink-0 rounded-full"
                  :class="store.hasAvailableSlot ? 'bg-[#c2ff00]' : 'bg-red-500'"
                ></div>
                <span class="text-lg">{{ store.activeEmployees.length }} frisører på jobb</span>
              </div>
              <div class="flex flex-wrap gap-3">
                <div
                  v-for="employee in store.activeEmployees"
                  :key="employee.id"
                  class="flex items-center bg-[#1a1a1f] rounded-full px-4 py-2"
                  data-testid="employee"
                >
                  <div class="relative">
                    <div :class="employee.color" class="w-6 h-6 rounded-full"></div>
                    <div
                      class="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#c2ff00] rounded-full border-2 border-[#0a0a0f]"
                    ></div>
                  </div>
                  <span class="text-sm ml-3 font-medium">{{ employee.name }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Metadata -->
          <div class="text-xs text-gray-500 space-y-0.5">
            <div>Side 1/1</div>
            <div>Sist oppdatert: {{ formatClock(store.lastUpdate) }}</div>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { useDisplayStore } from '../stores/display'
import { onMounted, onUnmounted } from 'vue'
import { formatClock } from '../format'

const store = useDisplayStore()


// Start polling when component mounts
onMounted(() => {
  store.startPolling()
})

// Clean up when component unmounts
onUnmounted(() => {
  store.cleanup()
})
</script>

<style scoped>
/* Scoped styles only for TV display */
:deep(body) {
  background: transparent;
}
</style>
