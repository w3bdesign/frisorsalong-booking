<template>
  <header class="border-b border-gray-200 bg-white">
    <div class="max-w-4xl mx-auto px-4 py-4 flex flex-wrap items-center gap-x-6 gap-y-3">
      <router-link to="/" class="text-xl sm:text-2xl text-primary-600 font-bold">
        Frisørsalong
      </router-link>
      <router-link
        to="/tv-display"
        class="text-base sm:text-lg font-medium text-gray-600 hover:text-primary-600"
      >
        TV-visning
      </router-link>
      <div class="w-full sm:w-[250px] sm:ml-auto">
        <WaitingTimeDisplay />
      </div>
    </div>
  </header>

  <main class="px-4 pb-16">
    <router-view />
  </main>
</template>

<script setup lang="ts">
import WaitingTimeDisplay from '@/features/customer/components/WaitingTimeDisplay.vue'
</script>
