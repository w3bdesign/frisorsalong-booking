<template>
  <div class="py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
    <div class="flex flex-wrap justify-between items-center gap-3 mb-6">
      <h1 class="text-2xl font-bold text-gray-900">Ansatte</h1>
      <BaseButton
        @click="showAddModal = true"
        variant="primary"
      >
        Legg til ansatt
      </BaseButton>
    </div>

    <!-- Toast Notification (the live region stays mounted so screen readers announce new messages) -->
    <div role="status" aria-live="polite">
      <div
        v-if="showToast"
        class="fixed top-4 right-4 left-4 sm:left-auto bg-green-100 border border-green-400 text-green-800 px-4 py-3 rounded-sm z-60 flex items-center shadow-lg"
      >
        <span class="mr-2" aria-hidden="true">✓</span>
        <p>{{ toastMessage }}</p>
      </div>
    </div>

    <!-- Loading and error states replace the table only before the first load:
         actions such as "Tilbakestill passord" also set them, and swapping the
         table out would remove the button that focus returns to. -->
    <div v-if="employeesStore.loading && !employeesStore.employees.length" class="text-center py-4 text-gray-700">
      Laster ansatte...
    </div>
    <div v-else-if="employeesStore.error && !employeesStore.employees.length" class="text-red-700 py-4" role="alert">
      {{ employeesStore.error }}
    </div>

    <!-- Employees Table: scrolls inside its card on narrow screens -->
    <div
      v-else
      class="bg-white rounded-lg shadow-sm overflow-x-auto"
      role="region"
      aria-label="Ansatte"
      tabindex="0"
    >
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th scope="col" class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Navn</th>
            <th scope="col" class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">E-post</th>
            <th scope="col" class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Spesialiseringer</th>
            <th scope="col" class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Status</th>
            <th scope="col" class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Handlinger</th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          <tr v-for="employee in employeesStore.employees" :key="employee.id">
            <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
              {{ employee.user.firstName }} {{ employee.user.lastName }}
            </td>
            <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
              {{ employee.user.email }}
            </td>
            <td class="px-4 py-4 sm:px-6 min-w-48">
              <span
                v-for="spec in employee.specializations"
                :key="spec"
                class="inline-block bg-gray-100 rounded-full px-3 py-1 text-sm font-semibold text-gray-700 mr-2 my-1"
              >
                {{ spec }}
              </span>
            </td>
            <td class="px-4 py-4 sm:px-6 whitespace-nowrap">
              <span
                :class="[
                  'px-2 inline-flex text-xs leading-5 font-semibold rounded-full',
                  employee.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                ]"
              >
                {{ employee.isActive ? 'Aktiv' : 'Inaktiv' }}
              </span>
            </td>
            <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm font-medium">
              <div class="flex gap-2">
                <BaseButton
                  @click="editEmployee(employee)"
                  variant="secondary"
                  size="sm"
                  :aria-label="`Rediger ${employee.user.firstName} ${employee.user.lastName}`"
                >
                  Rediger
                </BaseButton>
                <BaseButton
                  @click="resetEmployeePassword(employee)"
                  variant="secondary"
                  size="sm"
                  :aria-label="`Tilbakestill passord for ${employee.user.firstName} ${employee.user.lastName}`"
                >
                  Tilbakestill passord
                </BaseButton>
                <BaseButton
                  @click="confirmDelete(employee)"
                  variant="danger"
                  size="sm"
                  :aria-label="`Slett ${employee.user.firstName} ${employee.user.lastName}`"
                >
                  Slett
                </BaseButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Add/Edit Employee Modal -->
    <div v-if="showAddModal || showEditModal" class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gray-900/50 p-4">
      <div
        ref="formPanel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-form-title"
        tabindex="-1"
        class="w-full max-w-md rounded-lg bg-white p-4 shadow-xl focus:outline-hidden sm:p-6"
      >
        <h2 id="employee-form-title" class="text-xl font-bold text-gray-900 mb-4">
          {{ showEditModal ? 'Rediger ansatt' : 'Legg til ny ansatt' }}
        </h2>
        <form @submit.prevent="handleSubmit">
          <div class="space-y-4">
            <div>
              <label for="employee-first-name" class="block text-sm font-medium text-gray-700">Fornavn</label>
              <input
                id="employee-first-name"
                v-model="employeeForm.firstName"
                type="text"
                autocomplete="off"
                required
                :disabled="isSubmitting"
                class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
              />
            </div>
            <div>
              <label for="employee-last-name" class="block text-sm font-medium text-gray-700">Etternavn</label>
              <input
                id="employee-last-name"
                v-model="employeeForm.lastName"
                type="text"
                autocomplete="off"
                required
                :disabled="isSubmitting"
                class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
              />
            </div>
            <div>
              <label for="employee-email" class="block text-sm font-medium text-gray-700">E-post</label>
              <input
                id="employee-email"
                v-model="employeeForm.email"
                type="email"
                autocomplete="off"
                required
                :disabled="isSubmitting"
                class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
              />
            </div>
            <div>
              <label for="employee-specializations" class="block text-sm font-medium text-gray-700">Spesialiseringer</label>
              <input
                id="employee-specializations"
                v-model="specializationsInput"
                type="text"
                :disabled="isSubmitting"
                aria-describedby="employee-specializations-hint"
                class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
              />
              <p id="employee-specializations-hint" class="mt-1 text-xs text-gray-600">
                Skriv inn spesialiseringer adskilt med komma
              </p>
            </div>
            <div>
              <label for="employee-status" class="block text-sm font-medium text-gray-700">Status</label>
              <select
                id="employee-status"
                v-model="employeeForm.isActive"
                :disabled="isSubmitting"
                class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
              >
                <option :value="true">Aktiv</option>
                <option :value="false">Inaktiv</option>
              </select>
            </div>
          </div>
          <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <BaseButton
              type="button"
              @click="closeModal"
              :disabled="isSubmitting"
              variant="secondary"
            >
              Avbryt
            </BaseButton>
            <BaseButton
              type="submit"
              :disabled="isSubmitting"
              :loading="isSubmitting"
              variant="primary"
            >
              {{ showEditModal ? 'Oppdater' : 'Legg til' }}
            </BaseButton>
          </div>
        </form>
      </div>
    </div>

    <!-- Delete Confirmation Modal -->
    <div v-if="showDeleteModal" class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gray-900/50 p-4">
      <div
        ref="deletePanel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="employee-delete-title"
        aria-describedby="employee-delete-description"
        tabindex="-1"
        class="w-full max-w-md rounded-lg bg-white p-4 shadow-xl focus:outline-hidden sm:p-6"
      >
        <h2 id="employee-delete-title" class="text-xl font-bold text-gray-900 mb-4">Bekreft sletting</h2>
        <p id="employee-delete-description" class="text-gray-700">Er du sikker på at du vil slette denne ansatte?</p>
        <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <BaseButton
            @click="closeDeleteModal"
            variant="secondary"
          >
            Avbryt
          </BaseButton>
          <BaseButton
            @click="deleteSelectedEmployee"
            variant="danger"
          >
            Slett
          </BaseButton>
        </div>
      </div>
    </div>

    <!-- Password Modal -->
    <div v-if="showPasswordModal" class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gray-900/50 p-4">
      <div
        ref="passwordPanel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-password-title"
        tabindex="-1"
        class="w-full max-w-md rounded-lg bg-white p-4 shadow-xl focus:outline-hidden sm:p-6"
      >
        <div class="flex items-center mb-4">
          <div class="bg-green-100 rounded-full p-2 mr-3 shrink-0" aria-hidden="true">
            <svg class="h-6 w-6 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
            </svg>
          </div>
          <h2 id="employee-password-title" class="text-xl font-bold text-gray-900">{{ isPasswordReset ? 'Nytt passord generert' : 'Ansatt opprettet' }}</h2>
        </div>

        <div class="bg-yellow-50 border border-yellow-200 rounded-sm p-4 mb-4">
          <p class="text-yellow-800 mb-3">
            {{ isPasswordReset
              ? 'Dette er det nye midlertidige passordet for den ansatte.'
              : 'Dette er det midlertidige passordet for den nye ansatte.'
            }}
            Vennligst del dette med den ansatte på en sikker måte.
            Passordet vil kun vises denne ene gangen.
          </p>
          <div class="flex items-stretch gap-2">
            <div class="min-w-0 flex-1 bg-white p-3 rounded-sm border border-yellow-300 font-mono text-lg text-center break-all select-all">
              {{ temporaryPassword }}
            </div>
            <BaseButton
              @click="copyPassword"
              variant="secondary"
              size="sm"
              title="Kopier passord"
              aria-label="Kopier passord"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path d="M8 3a1 1 0 011-1h2a1 1 0 110 2H9a1 1 0 01-1-1z" />
                <path d="M6 3a2 2 0 00-2 2v11a2 2 0 002 2h8a2 2 0 002-2V5a2 2 0 00-2-2 3 3 0 01-3 3H9a3 3 0 01-3-3z" />
              </svg>
            </BaseButton>
          </div>
          <p role="status" class="text-green-800 text-sm mt-2 text-center">
            <template v-if="showCopiedMessage">Passord kopiert!</template>
          </p>
        </div>

        <div class="mt-6 flex justify-end">
          <BaseButton
            @click="closePasswordModal"
            variant="primary"
          >
            OK
          </BaseButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useDialog } from '../composables/useDialog'
import { useEmployeesStore } from '../stores/employees'
import type { Employee } from '@/types'
import BaseButton from '@/components/base/BaseButton.vue'

const employeesStore = useEmployeesStore()

const showAddModal = ref(false)
const showEditModal = ref(false)
const showDeleteModal = ref(false)
const showPasswordModal = ref(false)
const showToast = ref(false)
const toastMessage = ref('')
const selectedEmployee = ref<Employee | null>(null)
const specializationsInput = ref('')
const temporaryPassword = ref('')
const isSubmitting = ref(false)
const isPasswordReset = ref(false)
const showCopiedMessage = ref(false)

const employeeForm = ref({
  firstName: '',
  lastName: '',
  email: '',
  isActive: true,
  specializations: [] as string[]
})

onMounted(async () => {
  await employeesStore.fetchEmployees()
})

const showToastMessage = (message: string) => {
  toastMessage.value = message
  showToast.value = true
  setTimeout(() => {
    showToast.value = false
  }, 3000)
}

const editEmployee = (employee: Employee) => {
  selectedEmployee.value = employee
  employeeForm.value = {
    firstName: employee.user.firstName,
    lastName: employee.user.lastName,
    email: employee.user.email,
    isActive: employee.isActive,
    specializations: [...employee.specializations]
  }
  specializationsInput.value = employee.specializations.join(', ')
  showEditModal.value = true
}

const resetEmployeePassword = async (employee: Employee) => {
  try {
    const result = await employeesStore.resetPassword(employee.id)
    temporaryPassword.value = result.temporaryPassword
    isPasswordReset.value = true
    showPasswordModal.value = true
  } catch (error) {
    if (error instanceof Error) {
      showToastMessage(error.message)
    } else {
      showToastMessage('Kunne ikke tilbakestille passord')
    }
  }
}

const copyPassword = async () => {
  try {
    await navigator.clipboard.writeText(temporaryPassword.value)
    showCopiedMessage.value = true
    setTimeout(() => {
      showCopiedMessage.value = false
    }, 2000)
  } catch {
    showToastMessage('Kunne ikke kopiere passord')
  }
}

const confirmDelete = (employee: Employee) => {
  selectedEmployee.value = employee
  showDeleteModal.value = true
}

const deleteSelectedEmployee = async () => {
  if (selectedEmployee.value) {
    await employeesStore.deleteEmployee(selectedEmployee.value.id)
    showDeleteModal.value = false
    selectedEmployee.value = null
    showToastMessage('Ansatt slettet')
  }
}

const closeModal = () => {
  if (!isSubmitting.value) {
    showAddModal.value = false
    showEditModal.value = false
    selectedEmployee.value = null
    employeeForm.value = {
      firstName: '',
      lastName: '',
      email: '',
      isActive: true,
      specializations: []
    }
    specializationsInput.value = ''
  }
}

const closePasswordModal = () => {
  const message = isPasswordReset.value ? 'Passord tilbakestilt' : 'Ansatt opprettet'
  showPasswordModal.value = false
  temporaryPassword.value = ''
  isPasswordReset.value = false
  showToastMessage(message)
}

const closeDeleteModal = () => {
  showDeleteModal.value = false
}

// Register the form dialog first: when "Legg til" swaps it for the password
// dialog, focus must be handed back before the password dialog records its opener.
const formPanel = ref<HTMLElement | null>(null)
const deletePanel = ref<HTMLElement | null>(null)
const passwordPanel = ref<HTMLElement | null>(null)
useDialog(() => showAddModal.value || showEditModal.value, formPanel, closeModal)
useDialog(() => showDeleteModal.value, deletePanel, closeDeleteModal)
useDialog(() => showPasswordModal.value, passwordPanel, closePasswordModal)

const handleSubmit = async () => {
  if (isSubmitting.value) return;
  
  isSubmitting.value = true
  
  try {
    const employeeData = {
      ...employeeForm.value,
      specializations: specializationsInput.value.split(',').map(s => s.trim()).filter(Boolean)
    }

    if (showEditModal.value && selectedEmployee.value) {
      await employeesStore.updateEmployee(selectedEmployee.value.id, employeeData)
      showEditModal.value = false
      showToastMessage('Ansatt oppdatert')
    } else {
      const result = await employeesStore.createEmployee(employeeData)
      if (result.temporaryPassword) {
        temporaryPassword.value = result.temporaryPassword
        isPasswordReset.value = false
        showPasswordModal.value = true
      }
    }
  } catch (error) {
    console.error('Kunne ikke lagre ansatt:', error)
    if (error instanceof Error) {
      showToastMessage(error.message)
    } else {
      showToastMessage('Kunne ikke lagre ansatt')
    }
  } finally {
    isSubmitting.value = false
    if (!showEditModal.value) {
      showAddModal.value = false
    }
  }
}
</script>
