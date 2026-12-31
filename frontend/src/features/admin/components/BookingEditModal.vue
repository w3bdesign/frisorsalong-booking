<template>
  <div v-if="isOpen" class="fixed inset-0 z-50 overflow-y-auto">
    <div class="fixed inset-0 bg-gray-900/50" aria-hidden="true"></div>
    <div class="relative flex min-h-full items-end justify-center p-4 sm:items-center">
      <dialog
        open
        ref="panel"
        aria-modal="true"
        aria-labelledby="booking-edit-title"
        tabindex="-1"
        class="relative w-full max-w-lg rounded-lg bg-white p-4 text-left shadow-xl focus:outline-hidden sm:p-6"
      >
        <div class="absolute right-0 top-0 pr-3 pt-3 sm:pr-4 sm:pt-4">
          <BaseButton
            @click="closeModal"
            variant="secondary"
            size="sm"
            className="border-transparent! px-1.5! text-gray-500 hover:text-gray-700"
            aria-label="Lukk"
          >
            <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </BaseButton>
        </div>

        <h2 id="booking-edit-title" class="pr-10 text-lg font-semibold leading-6 text-gray-900">
          Rediger bestilling
        </h2>
        <div class="mt-4 space-y-4">
          <div>
            <label for="booking-edit-status" class="block text-sm font-medium text-gray-700">Status</label>
            <select
              id="booking-edit-status"
              v-model="editedBooking.status"
              class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500"
            >
              <option value="PENDING">Venter</option>
              <option value="CONFIRMED">Bekreftet</option>
              <option value="CANCELLED">Kansellert</option>
              <option value="COMPLETED">Fullført</option>
            </select>
          </div>

          <div>
            <label for="booking-edit-start" class="block text-sm font-medium text-gray-700">Dato og tid</label>
            <input
              id="booking-edit-start"
              type="datetime-local"
              :value="formatDateForInput(editedBooking.startTime)"
              @input="handleDateChange"
              class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500"
            />
          </div>

          <div>
            <label for="booking-edit-notes" class="block text-sm font-medium text-gray-700">Notater</label>
            <textarea
              id="booking-edit-notes"
              v-model="editedBooking.notes"
              rows="3"
              aria-describedby="booking-edit-notes-hint"
              class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500"
            ></textarea>
            <p id="booking-edit-notes-hint" class="mt-1 text-sm text-gray-600">
              Ikke skriv om helse eller annet sensitivt. Slettes etter 30 dager.
            </p>
          </div>
        </div>

        <div class="mt-5 flex flex-col-reverse gap-3 sm:mt-6 sm:flex-row sm:justify-end">
          <BaseButton
            @click="closeModal"
            variant="secondary"
          >
            Avbryt
          </BaseButton>
          <BaseButton
            @click="handleSave"
            variant="primary"
          >
            Lagre endringer
          </BaseButton>
        </div>
      </dialog>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useDialog } from '../composables/useDialog';
import type { BookingView } from '@/types';
import BaseButton from '@/components/base/BaseButton.vue';

const props = defineProps({
  isOpen: {
    type: Boolean,
    required: true
  },
  booking: {
    type: Object as () => BookingView | null,
    required: true
  }
});

const emit = defineEmits<{
  close: [];
  save: [booking: BookingView];
}>();

const editedBooking = ref<BookingView>({
  id: '',
  customerName: '',
  employeeName: '',
  serviceName: '',
  startTime: '',
  status: 'PENDING',
  notes: ''
});

watch(() => props.booking, (newBooking) => {
  if (newBooking) {
    editedBooking.value = { 
      ...newBooking,
      status: newBooking.status.toUpperCase() as BookingView['status']
    };
  }
}, { immediate: true });

const formatDateForInput = (dateString: string | undefined) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    // Format: YYYY-MM-DDThh:mm
    return date.toISOString().slice(0, 16);
  } catch (error) {
    console.error('Error formatting date for input:', error);
    return '';
  }
};

const handleDateChange = (event: Event) => {
  const input = event.target as HTMLInputElement;
  editedBooking.value.startTime = input.value;
};

const closeModal = () => {
  emit('close');
};

const handleSave = () => {
  emit('save', editedBooking.value);
};

const panel = ref<HTMLElement | null>(null);
useDialog(() => props.isOpen, panel, closeModal);
</script>
