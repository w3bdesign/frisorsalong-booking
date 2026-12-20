<template>
  <div class="py-6" data-test="dashboard-view">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <!-- Page heading + shortcuts. Heading scheme for every admin page: one <h1> per page,
           <h2> for cards/sections/dialogs, <h3> inside a section. -->
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 class="text-2xl font-bold text-gray-900">Kontrollpanel</h1>
        <div class="flex flex-wrap gap-3">
          <BaseButton
            variant="secondary"
            @click="navigateToBookings"
          >
            Se alle bestillinger
          </BaseButton>
          <BaseButton
            variant="secondary"
            @click="navigateToOrders"
          >
            Se fullførte bestillinger
          </BaseButton>
        </div>
      </div>

      <!-- Statistics Cards -->
      <div
        class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 mb-6"
        data-test="statistics-cards"
      >
        <div class="bg-white rounded-lg shadow-sm p-4 sm:p-6" data-test="total-bookings">
          <h2 class="text-lg font-semibold text-gray-900 mb-2">Totale bestillinger</h2>
          <p class="text-3xl font-bold text-primary-600">
            {{ bookingStore.totalBookings }}
          </p>
        </div>

        <div class="bg-white rounded-lg shadow-sm p-4 sm:p-6" data-test="today-bookings">
          <h2 class="text-lg font-semibold text-gray-900 mb-2">
            Dagens bestillinger
          </h2>
          <p class="text-3xl font-bold text-primary-600">
            {{ bookingStore.todayBookings }}
          </p>
        </div>

        <div class="bg-white rounded-lg shadow-sm p-4 sm:p-6" data-test="upcoming-bookings">
          <h2 class="text-lg font-semibold text-gray-900 mb-2">
            Kommende bestillinger
          </h2>
          <p class="text-3xl font-bold text-primary-600">
            {{ bookingStore.upcomingBookings }}
          </p>
        </div>
      </div>

      <!-- Bookings Table -->
      <section class="bg-white rounded-lg shadow-sm" data-test="bookings-table">
        <div class="p-4 sm:p-6 border-b border-gray-200">
          <div class="flex flex-wrap justify-between items-center gap-3">
            <h2 id="recent-bookings-title" class="text-xl font-semibold text-gray-900">Nylige bestillinger</h2>
            <BaseButton
              @click="handleRefresh"
              data-test="refresh-button"
              variant="primary"
              :loading="bookingStore.isLoading"
            >
              Oppdater
            </BaseButton>
          </div>
        </div>

        <div class="overflow-x-auto" role="region" aria-labelledby="recent-bookings-title" tabindex="0">
          <div
            v-if="bookingStore.isLoading"
            class="p-6 text-center text-gray-600"
            data-test="loading-state"
            role="status"
          >
            Laster bestillinger...
          </div>
          <div
            v-else-if="bookingStore.error"
            class="p-6 text-center text-red-700" role="alert"
            data-test="error-state"
          >
            {{ bookingStore.error }}
          </div>
          <div
            v-else-if="!bookingStore.bookings.length"
            class="p-12 text-center"
            data-test="empty-state"
          >
            <h3 class="text-lg font-medium text-gray-900 mb-1">Ingen bestillinger</h3>
            <p class="text-sm text-gray-600">Det er ingen aktive bestillinger for øyeblikket.</p>
          </div>
          <table v-else class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th
                  scope="col"
                  class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
                >
                  ID
                </th>
                <th
                  scope="col"
                  class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
                >
                  Kunde
                </th>
                <th
                  scope="col"
                  class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
                >
                  Ansatt
                </th>
                <th
                  scope="col"
                  class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
                >
                  Tjeneste
                </th>
                <th
                  scope="col"
                  class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
                >
                  Dato og tid
                </th>
                <th
                  scope="col"
                  class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
                >
                  Status
                </th>
                <th
                  scope="col"
                  class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
                >
                  Handlinger
                </th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              <tr
                v-for="booking in bookingStore.bookings"
                :key="booking.id"
                class="hover:bg-gray-50"
              >
                <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-600">
                  {{ booking.id }}
                </td>
                <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                  {{ booking.customerName }}
                </td>
                <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                  {{ booking.employeeName }}
                </td>
                <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                  {{ booking.serviceName }}
                </td>
                <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                  {{ formatDateTime(booking.startTime) }}
                </td>
                <td class="px-4 py-4 sm:px-6 whitespace-nowrap">
                  <span
                    :class="[
                      'px-2 inline-flex text-xs leading-5 font-semibold rounded-full',
                      getStatusColor(booking.status)
                    ]"
                  >
                    {{ getStatusText(booking.status) }}
                  </span>
                </td>
                <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm font-medium">
                  <BaseButton
                    variant="secondary"
                    size="sm"
                    @click="handleView(booking)"
                    data-test="view-button"
                    className="text-primary-700! hover:text-primary-900!"
                    :aria-label="`Vis bestilling for ${booking.customerName}`"
                  >
                    Vis
                  </BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Booking Details Modal -->
    <BookingDetailsModal
      :is-open="isModalOpen"
      :booking="selectedBooking"
      @close="closeModal"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useBookingStore } from "../stores/bookings";
import BookingDetailsModal from "../components/BookingDetailsModal.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import type { BookingView } from "@/types";

const router = useRouter();
const bookingStore = useBookingStore();
const isModalOpen = ref(false);
const selectedBooking = ref<BookingView | null>(null);

const navigateToBookings = () => {
  void router.push({ name: 'admin-bookings' });
};

const navigateToOrders = () => {
  void router.push({ name: 'admin-orders' });
};

const getStatusColor = (status: string | undefined): string => {
  switch (status?.toUpperCase()) {
    case "CONFIRMED":
      return "bg-green-100 text-green-800";
    case "PENDING":
      return "bg-yellow-100 text-yellow-800";
    case "CANCELLED":
      return "bg-red-100 text-red-800";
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
    case "CANCELLED":
      return "Kansellert";
    default:
      return "Ukjent";
  }
};

function formatDateTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('nb-NO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch (error) {
    console.error('Error formatting date:', error);
    return 'Dato ikke tilgjengelig';
  }
}

const handleRefresh = () => {
  void bookingStore.fetchDashboardStats(true);
};

const handleView = (booking: BookingView) => {
  selectedBooking.value = booking;
  isModalOpen.value = true;
};

const closeModal = () => {
  isModalOpen.value = false;
  selectedBooking.value = null;
};

onMounted(() => {
  void bookingStore.fetchDashboardStats();
});
</script>
