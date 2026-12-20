<template>
  <div class="py-6">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <h1 class="text-2xl font-bold text-gray-900 mb-6">Bestillinger</h1>

      <!-- Stats Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-8">
        <BaseCard
          title="Totalt antall bestillinger"
          :value="bookingStore.bookings.length"
          color="primary"
        >
          <template #icon>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </template>
        </BaseCard>

        <BaseCard
          title="Aktive bestillinger"
          :value="activeBookings.length"
          color="green"
        >
          <template #icon>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </template>
        </BaseCard>
      </div>

      <!-- Bookings Table -->
      <h2 id="active-bookings-title" class="sr-only">Aktive bestillinger</h2>
      <!-- Phones and iPad portrait: one card per booking, actions always visible -->
      <div class="lg:hidden" data-test="booking-cards">
        <p v-if="bookingStore.isLoading" class="rounded-lg bg-white p-4 text-sm text-gray-500 shadow-sm">
          Laster bestillinger...
        </p>
        <p
          v-else-if="bookingStore.error"
          class="rounded-lg bg-white p-4 text-sm text-red-700 shadow-sm"
        >
          {{ bookingStore.error }}
        </p>
        <p
          v-else-if="!bookingStore.bookings.length"
          class="rounded-lg bg-white p-4 text-sm text-gray-500 shadow-sm"
        >
          Ingen bestillinger funnet
        </p>
        <ul v-else class="space-y-3" aria-labelledby="active-bookings-title">
          <li
            v-for="booking in activeBookings"
            :key="booking.id"
            class="rounded-lg bg-white p-4 shadow-sm ring-1 ring-black/5"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="font-semibold text-gray-900">{{ booking.customerName }}</p>
                <p class="text-sm text-gray-600">{{ booking.serviceName }} · {{ booking.employeeName }}</p>
                <p class="mt-1 text-sm text-gray-500">{{ formatDateTime(booking.startTime) }}</p>
              </div>
              <span :class="getStatusClass(booking.status)" class="shrink-0">
                {{ getStatusText(booking.status) }}
              </span>
            </div>
            <BookingActions
              class="mt-4"
              :booking="booking"
              @confirm="handleConfirm(booking.id)"
              @complete="handleComplete(booking.id)"
              @edit="openEditModal(booking)"
              @cancel="handleCancel(booking.id)"
            />
          </li>
        </ul>
      </div>

      <!-- Desktop and iPad landscape: table -->
      <div
        class="hidden lg:block overflow-x-auto rounded-lg bg-white shadow-sm ring-1 ring-black/5"
        role="region"
        aria-labelledby="active-bookings-title"
        tabindex="0"
      >
              <table class="min-w-full divide-y divide-gray-300">
                <thead class="bg-gray-50">
                  <tr>
                    <th
                      scope="col"
                      class="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                    >
                      Dato og tid
                    </th>
                    <th
                      scope="col"
                      class="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                    >
                      Kunde
                    </th>
                    <th
                      scope="col"
                      class="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                    >
                      Tjeneste
                    </th>
                    <th
                      scope="col"
                      class="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                    >
                      Ansatt
                    </th>
                    <th
                      scope="col"
                      class="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                    >
                      Status
                    </th>
                    <th scope="col" class="relative py-3.5 pl-3 pr-4 sm:pr-6">
                      <span class="sr-only">Handlinger</span>
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 bg-white">
                  <tr v-if="bookingStore.isLoading">
                    <td
                      colspan="6"
                      class="px-3 py-4 text-sm text-gray-500 text-center"
                    >
                      Laster bestillinger...
                    </td>
                  </tr>
                  <tr v-else-if="bookingStore.error">
                    <td
                      colspan="6"
                      class="px-3 py-4 text-sm text-red-700 text-center"
                      role="alert"
                    >
                      {{ bookingStore.error }}
                    </td>
                  </tr>
                  <tr v-else-if="!bookingStore.bookings.length">
                    <td
                      colspan="6"
                      class="px-3 py-4 text-sm text-gray-500 text-center"
                    >
                      Ingen bestillinger funnet
                    </td>
                  </tr>
                  <tr
                    v-for="booking in activeBookings"
                    :key="booking.id"
                    class="hover:bg-gray-50"
                  >
                    <td
                      class="whitespace-nowrap px-3 py-4 text-sm text-gray-500"
                    >
                      {{ formatDateTime(booking.startTime) }}
                    </td>
                    <td
                      class="whitespace-nowrap px-3 py-4 text-sm text-gray-500"
                    >
                      {{ booking.customerName }}
                    </td>
                    <td
                      class="whitespace-nowrap px-3 py-4 text-sm text-gray-500"
                    >
                      {{ booking.serviceName }}
                    </td>
                    <td
                      class="whitespace-nowrap px-3 py-4 text-sm text-gray-500"
                    >
                      {{ booking.employeeName }}
                    </td>
                    <td class="whitespace-nowrap px-3 py-4 text-sm">
                      <span :class="getStatusClass(booking.status)">
                        {{ getStatusText(booking.status) }}
                      </span>
                    </td>
                    <td
                      class="relative whitespace-nowrap py-4 pl-3 pr-4 text-right text-sm font-medium sm:pr-6"
                    >
                      <BookingActions
                        :booking="booking"
                        align="end"
                        @confirm="handleConfirm(booking.id)"
                        @complete="handleComplete(booking.id)"
                        @edit="openEditModal(booking)"
                        @cancel="handleCancel(booking.id)"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
      </div>
    </div>

    <!-- Edit Modal -->
    <BookingEditModal
      :is-open="isEditModalOpen"
      :booking="selectedBooking"
      @close="closeEditModal"
      @save="handleSave"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, computed } from "vue";
import { useBookingStore } from "../stores/bookings";
import { useOrdersStore } from "../stores/orders";
import BookingActions from "../components/BookingActions.vue";
import BookingEditModal from "../components/BookingEditModal.vue";
import BaseCard from "@/components/base/BaseCard.vue";
import type { BookingView } from "@/types";

const bookingStore = useBookingStore();
const ordersStore = useOrdersStore();
const isEditModalOpen = ref(false);
const selectedBooking = ref<BookingView | null>(null);

// Filter to show active bookings (pending or confirmed)
const activeBookings = computed(() => {
  return bookingStore.bookings.filter(
    (booking) => 
      booking.status.toUpperCase() === "PENDING" || 
      booking.status.toUpperCase() === "CONFIRMED"
  );
});

const formatDateTime = (dateTime: string) => {
  try {
    const date = new Date(dateTime);
    return new Intl.DateTimeFormat("nb-NO", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch (error) {
    console.error("Error formatting date:", error);
    return "Dato ikke tilgjengelig";
  }
};

// Only active (PENDING/CONFIRMED) bookings are rendered, so every status
// passed to these helpers has an entry in the maps below.
const getStatusClass = (status: string) => {
  const upperStatus = status.toUpperCase();
  const classes = {
    PENDING: "bg-yellow-100 text-yellow-800",
    CONFIRMED: "bg-green-100 text-green-800",
    CANCELLED: "bg-red-100 text-red-800",
    COMPLETED: "bg-blue-100 text-blue-800",
  };
  return `inline-flex rounded-full px-2 text-xs font-semibold leading-5 ${
    classes[upperStatus as keyof typeof classes]
  }`;
};

const getStatusText = (status: string) => {
  const upperStatus = status.toUpperCase();
  const statusMap = {
    PENDING: "Venter",
    CONFIRMED: "Bekreftet",
    CANCELLED: "Kansellert",
    COMPLETED: "Fullført",
  };
  return statusMap[upperStatus as keyof typeof statusMap];
};

const openEditModal = (booking: BookingView) => {
  selectedBooking.value = booking;
  isEditModalOpen.value = true;
};

const closeEditModal = () => {
  selectedBooking.value = null;
  isEditModalOpen.value = false;
};

const handleSave = async (updatedBooking: Partial<BookingView>) => {
  if (!selectedBooking.value?.id) return;

  const success = await bookingStore.updateBooking(
    selectedBooking.value.id,
    updatedBooking
  );
  if (success) {
    closeEditModal();
  }
};

const handleConfirm = async (id: string | number) => {
  const success = await bookingStore.updateBooking(id, { status: "CONFIRMED" });
  if (success) {
    console.log("Booking confirmed");
  }
};

const handleComplete = async (id: string | number) => {
  if (
    !confirm(
      "Er du sikker på at du vil markere denne bestillingen som fullført?"
    )
  ) {
    return;
  }

  console.log("Starting completion for booking:", id);
  const success = await bookingStore.completeBooking(id);
  if (success) {
    console.log("Booking completed successfully");
    // Force refresh both bookings and orders
    console.log("Refreshing bookings and orders...");
    await Promise.all([
      bookingStore.fetchUpcomingBookings(true),
      ordersStore.fetchOrders(true),
    ]);
    console.log("Refresh complete");
  } else {
    console.error("Failed to complete booking");
  }
};

const handleCancel = async (id: string | number) => {
  if (!confirm("Er du sikker på at du vil kansellere denne bestillingen?")) {
    return;
  }

  const success = await bookingStore.cancelBooking(id);
  if (success) {
    console.log("Bestilling kansellert");
  }
};

onMounted(() => {
  void bookingStore.fetchUpcomingBookings();
});
</script>
