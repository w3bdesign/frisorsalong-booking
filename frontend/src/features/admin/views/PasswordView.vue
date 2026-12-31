<template>
  <div class="py-6 max-w-md mx-auto px-4 sm:px-6 lg:px-8">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Bytt passord</h1>
    <p v-if="authStore.user?.setupRequired === 'password'" class="mb-4 text-sm text-gray-700">
      Du har et midlertidig passord. Velg ditt eget for å fortsette.
    </p>

    <form class="space-y-4 rounded-lg bg-white p-4 shadow-sm sm:p-6" @submit.prevent="submit">
      <div>
        <label for="password-current" class="block text-sm font-medium text-gray-700">Nåværende passord</label>
        <input
          id="password-current"
          v-model="currentPassword"
          type="password"
          autocomplete="current-password"
          required
          :class="INPUT"
        />
      </div>
      <div>
        <label for="password-new" class="block text-sm font-medium text-gray-700">Nytt passord</label>
        <input
          id="password-new"
          v-model="newPassword"
          type="password"
          autocomplete="new-password"
          required
          minlength="15"
          maxlength="72"
          aria-describedby="password-new-hint"
          :class="INPUT"
        />
        <p id="password-new-hint" class="mt-1 text-sm text-gray-600">Minst 15 tegn. En lang setning er lettere å huske enn et komplisert ord.</p>
      </div>
      <div>
        <label for="password-repeat" class="block text-sm font-medium text-gray-700">Gjenta nytt passord</label>
        <input
          id="password-repeat"
          v-model="repeatPassword"
          type="password"
          autocomplete="new-password"
          required
          :class="INPUT"
        />
      </div>

      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <output class="block text-sm text-green-800">{{ changed ? 'Passordet er endret. Andre enheter er logget ut.' : '' }}</output>

      <BaseButton type="submit" variant="primary" :disabled="saving">
        {{ saving ? 'Lagrer...' : 'Bytt passord' }}
      </BaseButton>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/base/BaseButton.vue'
import api from '@/lib/api'
import { extractErrorMessage } from '@/lib/errors'
import { useAuthStore } from '../stores/auth'

const INPUT =
  'mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500'

const router = useRouter()
const authStore = useAuthStore()
const currentPassword = ref('')
const newPassword = ref('')
const repeatPassword = ref('')
const saving = ref(false)
const error = ref<string | null>(null)
const changed = ref(false)

const submit = async (): Promise<void> => {
  changed.value = false
  if (newPassword.value !== repeatPassword.value) {
    error.value = 'De nye passordene er ikke like'
    return
  }
  error.value = null
  saving.value = true
  try {
    // Changing the password ends every session; the response carries a new token for this one.
    const response = await api.patch<{ token: string }>('/auth/password', {
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
    })
    authStore.setToken(response.data.token)
    changed.value = true
    currentPassword.value = ''
    newPassword.value = ''
    repeatPassword.value = ''
    if (authStore.user?.setupRequired) {
      await authStore.refreshUser()
      await router.push({ name: 'admin-dashboard' })
    }
  } catch (err) {
    error.value = extractErrorMessage(err, 'Kunne ikke bytte passordet')
  } finally {
    saving.value = false
  }
}
</script>
