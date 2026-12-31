<template>
  <div class="py-6 max-w-md mx-auto px-4 sm:px-6 lg:px-8">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Totrinnsinnlogging</h1>

    <section
      v-if="recoveryCodes.length > 0"
      aria-labelledby="mfa-codes-title"
      class="space-y-4 rounded-lg bg-white p-4 shadow-sm sm:p-6"
    >
      <h2 id="mfa-codes-title" class="text-lg font-semibold text-gray-900">Lagre gjenopprettingskodene</h2>
      <p class="text-sm text-gray-700">
        Totrinnsinnlogging er slått på. Mister du telefonen, kan du logge inn med en av disse
        kodene. Hver kode virker én gang, og de vises bare nå.
      </p>
      <ul class="grid gap-2 font-mono text-sm text-gray-900 sm:grid-cols-2">
        <li v-for="recoveryCode in recoveryCodes" :key="recoveryCode">{{ recoveryCode }}</li>
      </ul>
      <BaseButton @click="finish">Jeg har lagret kodene</BaseButton>
    </section>

    <form
      v-else-if="setup"
      class="space-y-4 rounded-lg bg-white p-4 shadow-sm sm:p-6"
      @submit.prevent="confirm"
    >
      <p class="text-sm text-gray-700">
        Skann koden med en autentiseringsapp, for eksempel Google Authenticator eller Microsoft
        Authenticator. Skriv deretter inn koden appen viser.
      </p>
      <img :src="setup.image" alt="QR-kode for autentiseringsappen" class="mx-auto size-48" />
      <p class="text-sm text-gray-700">
        Kan du ikke skanne? Skriv inn denne nøkkelen i appen:
        <span class="mt-1 block break-all font-mono text-gray-900" data-test="mfa-secret">{{ setup.secret }}</span>
      </p>
      <div>
        <label for="mfa-code" class="block text-sm font-medium text-gray-700">Kode fra appen</label>
        <input
          id="mfa-code"
          v-model="code"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          required
          :class="INPUT"
        />
      </div>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <BaseButton type="submit" :disabled="saving">{{ saving ? 'Sjekker...' : 'Slå på' }}</BaseButton>
    </form>

    <form
      v-else
      class="space-y-4 rounded-lg bg-white p-4 shadow-sm sm:p-6"
      @submit.prevent="submitPassword"
    >
      <p class="text-sm text-gray-700">{{ intro }}</p>
      <div>
        <label for="mfa-password" class="block text-sm font-medium text-gray-700">Nåværende passord</label>
        <input
          id="mfa-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
          :class="INPUT"
        />
      </div>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <BaseButton type="submit" :variant="enabled ? 'danger' : 'primary'" :disabled="saving">
        {{ enabled ? 'Slå av' : 'Kom i gang' }}
      </BaseButton>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toString as toQrCode } from 'qrcode'
import BaseButton from '@/components/base/BaseButton.vue'
import api from '@/lib/api'
import { extractErrorMessage } from '@/lib/errors'
import { useAuthStore } from '../stores/auth'

const INPUT =
  'mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500'

const router = useRouter()
const authStore = useAuthStore()

const password = ref('')
const code = ref('')
const saving = ref(false)
const error = ref<string | null>(null)
const setup = ref<{ secret: string; image: string } | null>(null)
const recoveryCodes = ref<string[]>([])

const enabled = computed(() => authStore.user?.mfaEnabled === true)
const intro = computed(() => {
  if (enabled.value) {
    return authStore.isAdmin
      ? 'Totrinnsinnlogging er på. Slår du den av, må du sette den opp på nytt før du kan bruke kontrollpanelet, for eksempel med en ny telefon.'
      : 'Totrinnsinnlogging er på. Skriv inn passordet for å slå den av.'
  }
  return authStore.isAdmin
    ? 'Administratorer må logge inn med en kode fra telefonen i tillegg til passordet. Skriv inn passordet for å sette det opp.'
    : 'Beskytt kontoen med en kode fra telefonen i tillegg til passordet. Skriv inn passordet for å sette det opp.'
})

/** Runs one request, with the shared busy state and error text. */
const run = async (work: () => Promise<void>, fallback: string): Promise<void> => {
  error.value = null
  saving.value = true
  try {
    await work()
  } catch (err) {
    error.value = extractErrorMessage(err, fallback)
  } finally {
    saving.value = false
  }
}

const begin = async (): Promise<void> => {
  const { data } = await api.post<{ secret: string; otpauthUrl: string }>('/auth/mfa/setup', {
    currentPassword: password.value,
  })
  // Drawn in the browser: the secret must not go to a QR service.
  const svg = await toQrCode(data.otpauthUrl, { type: 'svg', margin: 1 })
  setup.value = { secret: data.secret, image: `data:image/svg+xml,${encodeURIComponent(svg)}` }
  password.value = ''
}

const disable = async (): Promise<void> => {
  await api.post('/auth/mfa/disable', { currentPassword: password.value })
  password.value = ''
  await authStore.refreshUser()
}

const submitPassword = (): Promise<void> =>
  enabled.value
    ? run(disable, 'Kunne ikke slå av totrinnsinnlogging')
    : run(begin, 'Kunne ikke starte oppsettet')

const confirm = (): Promise<void> =>
  run(async () => {
    const { data } = await api.post<{ token: string; recoveryCodes: string[] }>('/auth/mfa/confirm', {
      code: code.value,
    })
    // Turning it on ends every session; this token continues this one.
    authStore.setToken(data.token)
    recoveryCodes.value = data.recoveryCodes
    setup.value = null
    code.value = ''
    await authStore.refreshUser()
  }, 'Kunne ikke slå på totrinnsinnlogging')

const finish = (): void => {
  recoveryCodes.value = []
  void router.push({ name: 'admin-dashboard' })
}
</script>
