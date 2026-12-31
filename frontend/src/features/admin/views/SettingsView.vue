<template>
  <div class="py-6 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Innstillinger</h1>

    <output v-if="!form && store.loading" class="block text-gray-700">Henter innstillinger...</output>

    <div v-else-if="!form" role="alert" class="text-red-700">
      {{ store.error ?? 'Kunne ikke hente innstillingene' }}
    </div>

    <form v-else class="space-y-6" @submit.prevent="save(form)">
      <section class="rounded-lg bg-white p-4 shadow-sm sm:p-6" aria-labelledby="settings-salon">
        <h2 id="settings-salon" class="text-lg font-semibold text-gray-900 mb-4">Salongen</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label for="settings-shop-name" class="block text-sm font-medium text-gray-700">Navn</label>
            <input id="settings-shop-name" v-model.trim="form.shopName" type="text" required maxlength="100" :class="INPUT" />
          </div>
          <div>
            <label for="settings-daily-limit" class="block text-sm font-medium text-gray-700">Maks drop-in per dag</label>
            <input id="settings-daily-limit" v-model.number="form.dailyBookingLimit" type="number" min="1" max="1000" required :class="INPUT" />
          </div>
          <div>
            <label for="settings-last-join" class="block text-sm font-medium text-gray-700">
              Siste innsjekk (minutter før stenging)
            </label>
            <input id="settings-last-join" v-model.number="form.lastJoinMinutesBeforeClose" type="number" min="0" max="240" required :class="INPUT" />
          </div>
          <div class="sm:col-span-2">
            <label for="settings-privacy-contact" class="block text-sm font-medium text-gray-700">Kontakt for personvern</label>
            <input
              id="settings-privacy-contact"
              v-model.trim="form.privacyContact"
              type="text"
              maxlength="200"
              aria-describedby="settings-privacy-hint"
              :class="INPUT"
            />
            <p id="settings-privacy-hint" class="mt-1 text-sm text-gray-600">
              Vises for alle på personvernsiden. Skriv firmanavn og e-post eller telefon.
            </p>
          </div>
        </div>
      </section>

      <section class="rounded-lg bg-white p-4 shadow-sm sm:p-6" aria-labelledby="settings-hours">
        <h2 id="settings-hours" class="text-lg font-semibold text-gray-900 mb-4">Åpningstider</h2>
        <ul class="divide-y divide-gray-200">
          <li v-for="day in WEEKDAYS" :key="day" class="flex flex-wrap items-center gap-x-6 gap-y-2 py-3" :data-test="`day-${day}`">
            <!-- Phones: the day and checkbox on one line, both times on the next. -->
            <div class="flex items-center gap-4">
              <span class="w-20 font-medium text-gray-900">{{ WEEKDAY_LABELS[day] }}</span>
              <label class="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  class="h-4 w-4 rounded-sm border-gray-300 text-primary-600 focus:ring-primary-500"
                  :checked="form.openingHours[day] !== null"
                  @change="toggleDay(form, day)"
                />
                Åpent
              </label>
            </div>
            <div v-if="form.openingHours[day]" class="flex items-center gap-4">
              <label class="inline-flex items-center gap-2 text-sm text-gray-700">
                Fra
                <input v-model="form.openingHours[day].open" type="time" required :class="TIME_INPUT" :aria-label="`${WEEKDAY_LABELS[day]} åpner`" />
              </label>
              <label class="inline-flex items-center gap-2 text-sm text-gray-700">
                Til
                <input v-model="form.openingHours[day].close" type="time" required :class="TIME_INPUT" :aria-label="`${WEEKDAY_LABELS[day]} stenger`" />
              </label>
            </div>
            <span v-else class="text-sm text-gray-500">Stengt</span>
          </li>
        </ul>
      </section>

      <section class="rounded-lg bg-white p-4 shadow-sm sm:p-6" aria-labelledby="settings-closed">
        <h2 id="settings-closed" class="text-lg font-semibold text-gray-900 mb-1">Stengte dager</h2>
        <p class="text-sm text-gray-600 mb-4">Helligdager, ferie og andre dager salongen holder stengt.</p>
        <ul v-if="form.closedDates.length" class="mb-4 divide-y divide-gray-200" data-test="closed-dates">
          <li v-for="date in form.closedDates" :key="date" class="flex items-center justify-between gap-3 py-2">
            <span class="text-gray-900">{{ formatDate(date) }}</span>
            <BaseButton variant="secondary" size="sm" :aria-label="`Fjern ${formatDate(date)}`" @click="removeDate(form, date)">
              Fjern
            </BaseButton>
          </li>
        </ul>
        <p v-else class="mb-4 text-sm text-gray-500">Ingen stengte dager lagt inn.</p>
        <div class="flex flex-wrap items-end gap-3">
          <div>
            <label for="settings-new-closed-date" class="block text-sm font-medium text-gray-700">Ny stengt dag</label>
            <input id="settings-new-closed-date" v-model="newClosedDate" type="date" :class="INPUT" />
          </div>
          <BaseButton variant="secondary" :disabled="!newClosedDate" @click="addDate(form)">Legg til</BaseButton>
        </div>
      </section>

      <div class="flex flex-wrap items-center gap-4">
        <BaseButton type="submit" :loading="store.saving">Lagre innstillinger</BaseButton>
        <output class="text-sm text-green-800">{{ saved ? 'Innstillingene er lagret.' : '' }}</output>
      </div>
      <p v-if="store.error" role="alert" class="text-red-700">{{ store.error }}</p>
    </form>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, toRaw } from 'vue'
import BaseButton from '@/components/base/BaseButton.vue'
import { WEEKDAYS, WEEKDAY_LABELS, type Weekday } from '@/lib/weekdays'
import { useSettingsStore, type ShopSettings } from '../stores/settings'

const INPUT =
  'mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500'
const TIME_INPUT =
  'rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500'

const store = useSettingsStore()
// structuredClone cannot copy Vue's reactive proxies, so copy the raw object.
const copyOf = (settings: ShopSettings): ShopSettings => structuredClone(toRaw(settings))
/** An editable copy: nothing changes on the server until "Lagre". */
const form = ref<ShopSettings | null>(null)
const newClosedDate = ref('')
const saved = ref(false)

const dateFormat = new Intl.DateTimeFormat('nb-NO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const formatDate = (date: string): string => dateFormat.format(new Date(`${date}T00:00:00Z`))

// The handlers get the form from the template, where it is known to be loaded.
const toggleDay = (settings: ShopSettings, day: Weekday): void => {
  settings.openingHours[day] = settings.openingHours[day] ? null : { open: '09:00', close: '17:00' }
}

/** The button is disabled until a date is picked. */
const addDate = (settings: ShopSettings): void => {
  settings.closedDates = [...new Set([...settings.closedDates, newClosedDate.value])].sort((a, b) =>
    a.localeCompare(b),
  )
  newClosedDate.value = ''
}

const removeDate = (settings: ShopSettings, date: string): void => {
  settings.closedDates = settings.closedDates.filter((closed) => closed !== date)
}

const save = async (settings: ShopSettings): Promise<void> => {
  saved.value = false
  const stored = await store.saveSettings(settings)
  if (stored) {
    saved.value = true
    form.value = copyOf(stored)
  }
}

onMounted(async () => {
  await store.fetchSettings()
  form.value = store.settings ? copyOf(store.settings) : null
})
</script>
