<template>
  <!-- Chart.js needs a sized, relative parent when maintainAspectRatio is off. -->
  <figure class="relative h-64 bg-white rounded-lg sm:h-80">
    <figcaption class="sr-only">{{ chartTitle }}</figcaption>
    <canvas ref="chartRef"></canvas>
  </figure>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue';
import { Chart, type TooltipItem } from 'chart.js/auto';
import type { Order } from '@/types';

const props = defineProps({
  orders: {
    type: Array as () => Order[],
    required: true
  }
});

const chartRef = ref<HTMLCanvasElement | null>(null);
let chart: Chart | null = null;

const chartTitle = computed(() => {
  if (props.orders.length === 0) return 'Omsetning per time';
  
  // Check if all orders are from the same employee
  const firstEmployeeId = props.orders[0].booking.employee.id;
  const allSameEmployee = props.orders.every(order => order.booking.employee.id === firstEmployeeId);
  
  if (allSameEmployee) {
    const employeeName = `${props.orders[0].booking.employee.user.firstName} ${props.orders[0].booking.employee.user.lastName}`;
    return `Omsetning per time - ${employeeName}`;
  }
  
  return 'Omsetning per time';
});

function prepareChartData() {
  // Total revenue per hour of the day (0-23)
  const totalsByHour = new Map<number, number>();
  for (const order of props.orders) {
    const hour = new Date(order.completedAt).getHours();
    totalsByHour.set(hour, (totalsByHour.get(hour) ?? 0) + Number.parseFloat(order.totalAmount));
  }

  // Every hour from 00:00 to 23:00, including hours without orders
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const labels = hours.map((hour) => `${hour.toString().padStart(2, '0')}:00`);
  const data = hours.map((hour) => totalsByHour.get(hour) ?? 0);

  return {
    labels,
    datasets: [{
      label: 'Omsetning per time',
      data: data,
      // Brand primary-600 (#0369a1).
      backgroundColor: 'rgba(3, 105, 161, 0.25)',
      borderColor: 'rgb(3, 105, 161)',
      borderWidth: 1
    }]
  };
}

function createChart(): void {
  // The canvas ref is always bound once mounted; only the 2d context can be missing.
  const ctx = chartRef.value?.getContext('2d');
  if (!ctx) return;

  // Destroy existing chart if it exists
  if (chart) {
    chart.destroy();
  }

  chart = new Chart(ctx, {
    type: 'bar',
    data: prepareChartData(),
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: function(tickValue: number | string): string {
              const value = typeof tickValue === 'string' ? Number.parseFloat(tickValue) : tickValue;
              return new Intl.NumberFormat('nb-NO', {
                style: 'currency',
                currency: 'NOK',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
              }).format(value);
            }
          }
        }
      },
      plugins: {
        title: {
          display: true,
          text: chartTitle.value,
          font: {
            size: 16,
            weight: 'bold'
          }
        },
        tooltip: {
          callbacks: {
            label: function(tooltipItem: TooltipItem<'bar'>): string {
              const value = typeof tooltipItem.raw === 'number' ? tooltipItem.raw : 0;
              return new Intl.NumberFormat('nb-NO', {
                style: 'currency',
                currency: 'NOK',
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              }).format(value);
            }
          }
        }
      }
    }
  });
}

watch([() => props.orders, chartTitle], () => {
  createChart();
}, { deep: true });

onMounted(() => {
  createChart();
});
</script>
