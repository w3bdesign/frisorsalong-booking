<template>
  <div class="py-6">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div class="flex flex-wrap justify-between items-center gap-3 mb-6">
        <h1 class="text-2xl font-bold text-gray-900">Fullførte bestillinger</h1>
        <BaseButton
          @click="refreshData"
          variant="primary"
          :loading="loading"
        >
          Oppdater
        </BaseButton>
      </div>

      <!-- Error Display -->
      <div v-if="error" class="mb-4 bg-red-50 border border-red-400 text-red-700 px-4 py-3 rounded-sm relative" role="alert">
        <span class="block sm:inline">{{ error }}</span>
      </div>

      <!-- Filters -->
      <div class="mb-6 bg-white p-4 rounded-lg shadow-sm space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label for="orders-date" class="block text-sm font-medium text-gray-700 mb-2"
              >Velg dato</label
            >
            <div class="flex gap-2">
              <input
                id="orders-date"
                type="date"
                v-model="selectedDate"
                class="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 min-w-0"
              />
              <BaseButton
                @click="clearDate"
                variant="secondary"
                class="whitespace-nowrap"
              >
                Fjern dato
              </BaseButton>
            </div>
          </div>
          <div>
            <label for="orders-employee" class="block text-sm font-medium text-gray-700 mb-2"
              >Velg ansatt</label
            >
            <select
              id="orders-employee"
              v-model="selectedEmployeeId"
              class="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500"
            >
              <option value="">Alle ansatte</option>
              <option v-for="employee in activeEmployees" :key="employee.id" :value="employee.id">
                {{ employee.user.firstName }} {{ employee.user.lastName }}
              </option>
            </select>
          </div>
        </div>
        <div class="flex justify-end">
          <BaseButton
            @click="showAllOrders"
            variant="secondary"
          >
            Vis alle ordre
          </BaseButton>
        </div>
      </div>

      <!-- Chart -->
      <div class="mb-6 bg-white p-4 rounded-lg shadow-sm">
        <OrdersChart :orders="filteredOrders" />
      </div>

      <!-- Loading and Error States -->
      <div v-if="loading" class="text-center py-4 text-gray-700" role="status">
        Laster data...
      </div>

      <div v-else-if="error" class="text-red-700 py-4">
        {{ error }}
      </div>

      <div v-else-if="filteredOrders.length === 0" class="text-center py-4 text-gray-700">
        Ingen fullførte bestillinger funnet for valgte filtre.
      </div>

      <!-- Orders Table -->
      <div
        v-else
        class="bg-white shadow-sm rounded-lg overflow-x-auto"
        role="region"
        aria-label="Fullførte bestillinger"
        tabindex="0"
      >
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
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
                Varighet
              </th>
              <th
                scope="col"
                class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
              >
                Pris
              </th>
              <th
                scope="col"
                class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
              >
                Fullført
              </th>
              <th
                scope="col"
                class="px-4 py-3 sm:px-6 text-left text-xs font-medium text-gray-600 uppercase tracking-wider"
              >
                Notater
              </th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            <tr v-for="order in filteredOrders" :key="order.id">
              <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                {{ order.booking.customer.firstName }}
                {{ order.booking.customer.lastName }}
              </td>
              <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                {{ order.booking.employee.user.firstName }}
                {{ order.booking.employee.user.lastName }}
              </td>
              <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                {{ order.booking.service.name }}
              </td>
              <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                {{ order.booking.service.duration }} minutter
              </td>
              <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                {{ formatPrice(order.totalAmount) }}
              </td>
              <td class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm text-gray-900">
                {{ formatTime(order.completedAt) }}
              </td>
              <td class="px-4 py-4 sm:px-6 min-w-64 text-sm text-gray-900">
                {{ order.notes || "-" }}
              </td>
            </tr>
            <!-- Total Row -->
            <tr class="bg-gray-50">
              <td
                colspan="4"
                class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm font-medium text-gray-900"
              >
                Total
              </td>
              <td
                class="px-4 py-4 sm:px-6 whitespace-nowrap text-sm font-medium text-gray-900"
              >
                {{ formatPrice(totalAmount) }}
              </td>
              <td colspan="2"></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from "vue";
import { useOrdersStore } from "../stores/orders";
import { useEmployeesStore } from "../stores/employees";
import { storeToRefs } from "pinia";
import OrdersChart from "../components/OrdersChart.vue";
import BaseButton from "@/components/base/BaseButton.vue";

const ordersStore = useOrdersStore();
const employeesStore = useEmployeesStore();
const { orders, loading, error } = storeToRefs(ordersStore);
const { employees } = storeToRefs(employeesStore);

// Set up periodic refresh
let refreshInterval: number | null = null;

// Date handling - initialize with today's date in local timezone
const today = new Date();
const selectedDate = ref(today.toISOString().split("T")[0]);
const selectedEmployeeId = ref("");

const activeEmployees = computed(() => {
  return employees.value.filter(emp => emp.isActive);
});

const filteredOrders = computed(() => {
  let filtered = orders.value;

  // Filter by date
  if (selectedDate.value) {
    const selectedDateObj = new Date(selectedDate.value);
    const startOfDay = new Date(
      selectedDateObj.getFullYear(),
      selectedDateObj.getMonth(),
      selectedDateObj.getDate()
    );
    const endOfDay = new Date(
      selectedDateObj.getFullYear(),
      selectedDateObj.getMonth(),
      selectedDateObj.getDate(),
      23,
      59,
      59,
      999
    );

    filtered = filtered.filter((order) => {
      const orderDate = new Date(order.completedAt);
      return orderDate >= startOfDay && orderDate <= endOfDay;
    });
  }

  // Filter by employee
  if (selectedEmployeeId.value) {
    filtered = filtered.filter((order) => 
      order.booking.employee.id === selectedEmployeeId.value
    );
  }

  return filtered;
});

const totalAmount = computed(() => {
  return filteredOrders.value.reduce((sum, order) => {
    return sum + Number.parseFloat(order.totalAmount);
  }, 0);
});

function formatTime(dateString: string): string {
  if (!dateString) return "";
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat("nb-NO", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch (error) {
    console.error("Error formatting time:", error);
    return "Tid ikke tilgjengelig";
  }
}

function formatPrice(price: string | number): string {
  try {
    const amount = typeof price === "string" ? Number.parseFloat(price) : price;
    return new Intl.NumberFormat("nb-NO", {
      style: "currency",
      currency: "NOK",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch (error) {
    console.error("Error formatting price:", error);
    return "NOK -";
  }
}

function refreshData() {
  void ordersStore.fetchOrders(true);
  void employeesStore.fetchEmployees();
}

function showAllOrders() {
  selectedDate.value = "";
  selectedEmployeeId.value = "";
}

function clearDate() {
  selectedDate.value = "";
}

// Watch for filter changes to log filtering info
watch([selectedDate, selectedEmployeeId, orders], () => {
  console.log("Filtering debug:");
  console.log("Selected date:", selectedDate.value);
  console.log("Selected employee:", selectedEmployeeId.value);
  console.log("Total orders:", orders.value.length);
  console.log("Filtered orders:", filteredOrders.value.length);
});

onMounted(async () => {
  await Promise.all([
    ordersStore.fetchOrders(),
    employeesStore.fetchEmployees()
  ]);
  
  // Set up periodic refresh every 5 minutes
  refreshInterval = window.setInterval(() => {
    void ordersStore.fetchOrders();
    void employeesStore.fetchEmployees();
  }, 300000); // 5 minutes in milliseconds
});

onUnmounted(() => {
  if (refreshInterval !== null) {
    clearInterval(refreshInterval);
  }
});
</script>
