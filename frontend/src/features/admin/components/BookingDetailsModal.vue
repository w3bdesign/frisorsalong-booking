<template>
  <div v-if="isOpen" class="fixed inset-0 z-50 overflow-y-auto">
    <div class="fixed inset-0 bg-gray-900/50" aria-hidden="true"></div>
    <div class="relative flex min-h-full items-end justify-center p-4 sm:items-center">
      <dialog
        open
        ref="panel"
        aria-modal="true"
        aria-labelledby="booking-details-title"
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

        <h2 id="booking-details-title" class="pr-10 text-lg font-semibold leading-6 text-gray-900">
          Bestillingsdetaljer
        </h2>
        <dl class="mt-4 space-y-4">
          <div>
            <dt class="text-sm font-medium text-gray-700">Kunde</dt>
            <dd id="customer-name" class="mt-1 text-sm text-gray-900">{{ booking?.customerName }}</dd>
          </div>

          <div>
            <dt class="text-sm font-medium text-gray-700">Ansatt</dt>
            <dd id="employee-name" class="mt-1 text-sm text-gray-900">{{ booking?.employeeName }}</dd>
          </div>

          <div>
            <dt class="text-sm font-medium text-gray-700">Tjeneste</dt>
            <dd id="service-name" class="mt-1 text-sm text-gray-900">{{ booking?.serviceName }}</dd>
          </div>

          <div>
            <dt class="text-sm font-medium text-gray-700">Status</dt>
            <dd id="booking-status" class="mt-1">
              <span
                :class="[
                  'px-2 inline-flex text-xs leading-5 font-semibold rounded-full',
                  getStatusColor(booking?.status)
                ]"
              >
                {{ getStatusText(booking?.status) }}
              </span>
            </dd>
          </div>

          <div>
            <dt class="text-sm font-medium text-gray-700">Dato og tid</dt>
            <dd id="booking-datetime" class="mt-1 text-sm text-gray-900">{{ formatDateTime(booking?.startTime) }}</dd>
          </div>

          <div>
            <dt class="text-sm font-medium text-gray-700">Betaling</dt>
            <dd v-if="paymentLoading" class="mt-1 text-sm text-gray-600">Henter betaling...</dd>
            <dd v-else-if="payment" class="mt-1 text-sm text-gray-900" data-test="payment">
              {{ paymentStatusText(payment.status) }} ·
              {{ formatAmount(payment.amount, payment.currency) }} ·
              via {{ providerName(payment.provider) }}
              <span v-if="payment.failureReason" class="block text-red-600">
                {{ payment.failureReason }}
              </span>
            </dd>
            <dd v-else class="mt-1 text-sm text-gray-600" data-test="payment">
              Ikke betalt på nett (betales i salongen)
            </dd>
          </div>

          <div v-if="booking?.notes">
            <dt class="text-sm font-medium text-gray-700">Notater</dt>
            <dd id="booking-notes" class="mt-1 text-sm text-gray-900">{{ booking?.notes }}</dd>
          </div>
        </dl>

        <div class="mt-5 flex justify-end sm:mt-6">
          <BaseButton
            @click="closeModal"
            variant="secondary"
            aria-label="Lukk modal"
            className="w-full sm:w-auto"
          >
            Lukk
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
import api from '@/lib/api';

interface BookingPayment {
  status: string;
  amount: number;
  currency: string;
  provider: string;
  failureReason: string | null;
}

const props = defineProps<{
  isOpen: boolean;
  booking: BookingView | null;
}>();

const payment = ref<BookingPayment | null>(null);
const paymentLoading = ref(false);

// Load the booking's online payment (if any) each time the modal opens.
watch(
  () => [props.isOpen, props.booking?.id] as const,
  async ([isOpen, bookingId]) => {
    payment.value = null;
    if (!isOpen || bookingId === undefined) return;
    paymentLoading.value = true;
    try {
      const response = await api.get<BookingPayment | ''>(`/payments/booking/${bookingId}`);
      payment.value = response.data || null;
    } catch {
      payment.value = null;
    } finally {
      paymentLoading.value = false;
    }
  },
  { immediate: true },
);

const PAYMENT_STATUS_TEXT = new Map<string, string>([
  ['pending', 'Venter'],
  ['authorized', 'Reservert'],
  ['captured', 'Betalt'],
  ['failed', 'Avvist'],
  ['cancelled', 'Avbrutt'],
  ['refunded', 'Refundert'],
]);

const paymentStatusText = (status: string): string => PAYMENT_STATUS_TEXT.get(status) ?? status;

// Staff see a readable name; real providers (Vipps, Stripe) are shown as they are.
const PROVIDER_NAMES = new Map<string, string>([['fake', 'testbetaling']]);
const providerName = (provider: string): string => PROVIDER_NAMES.get(provider) ?? provider;

const formatAmount = (amount: number, currency: string): string =>
  new Intl.NumberFormat('nb-NO', { style: 'currency', currency }).format(amount);

const emit = defineEmits<{
  close: [];
}>();

const getStatusColor = (status: string | undefined): string => {
  switch (status?.toUpperCase()) {
    case "CONFIRMED":
      return "bg-green-100 text-green-800";
    case "PENDING":
    case "AWAITING_PAYMENT":
      return "bg-yellow-100 text-yellow-800";
    case "CANCELLED":
      return "bg-red-100 text-red-800";
    case "COMPLETED":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
};

const getStatusText = (status: string | undefined): string => {
  switch (status?.toUpperCase()) {
    case "CONFIRMED":
      return "Bekreftet";
    case "PENDING":
      return "Venter";
    case "AWAITING_PAYMENT":
      return "Venter på betaling";
    case "CANCELLED":
      return "Kansellert";
    case "COMPLETED":
      return "Fullført";
    default:
      return "Ukjent";
  }
};

const formatDateTime = (dateString: string | undefined): string => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('nb-NO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Oslo',
    }).format(date);
  } catch (error) {
    console.error('Error formatting date:', error);
    return 'Dato ikke tilgjengelig';
  }
};

const closeModal = () => {
  emit('close');
};

const panel = ref<HTMLElement | null>(null);
useDialog(() => props.isOpen, panel, closeModal);
</script>
