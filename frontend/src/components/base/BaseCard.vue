<template>
  <div class="bg-white rounded-lg shadow-sm p-6">
    <div class="flex items-center">
      <div
        aria-hidden="true"
        :class="[
          'shrink-0 p-3 rounded-full',
          iconColorClasses[props.color]
        ]"
      >
        <slot name="icon"></slot>
      </div>
      <div class="ml-4 min-w-0">
        <h2 class="text-lg font-medium text-gray-900">{{ props.title }}</h2>
        <p
          class="mt-1 text-3xl font-semibold"
          :class="valueColorClasses[props.color]"
        >
          {{ props.value }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CardProps, CardColor } from '@/types/components';

const props = withDefaults(defineProps<CardProps>(), {
  color: 'primary'
});

const iconColorClasses: Record<CardColor, string> = {
  primary: 'bg-primary-100 text-primary-600',
  green: 'bg-green-100 text-green-600',
  blue: 'bg-blue-100 text-blue-600',
  red: 'bg-red-100 text-red-600',
  yellow: 'bg-yellow-100 text-yellow-600',
};

// One step darker than the icon tint so the figures clear WCAG AA contrast on white.
const valueColorClasses: Record<CardColor, string> = {
  primary: 'text-primary-700',
  green: 'text-green-700',
  blue: 'text-blue-700',
  red: 'text-red-700',
  yellow: 'text-yellow-700',
};
</script>
