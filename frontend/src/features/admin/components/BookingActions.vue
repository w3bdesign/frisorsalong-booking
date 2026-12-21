<template>
  <div class="flex flex-wrap gap-2" :class="align === 'end' ? 'justify-end' : ''">
    <BaseButton
      v-if="status === 'PENDING'"
      @click="$emit('confirm')"
      variant="primary"
      size="sm"
      :aria-label="`Bekreft bestilling for ${booking.customerName}`"
    >
      Bekreft
    </BaseButton>
    <BaseButton
      v-if="status === 'CONFIRMED'"
      @click="$emit('complete')"
      variant="primary"
      size="sm"
      :aria-label="`Fullfør bestilling for ${booking.customerName}`"
    >
      Fullfør
    </BaseButton>
    <BaseButton
      @click="$emit('edit')"
      variant="secondary"
      size="sm"
      :aria-label="`Rediger bestilling for ${booking.customerName}`"
    >
      Rediger
    </BaseButton>
    <BaseButton
      @click="$emit('cancel')"
      variant="danger"
      size="sm"
      :aria-label="`Kanseller bestilling for ${booking.customerName}`"
    >
      Kanseller
    </BaseButton>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/base/BaseButton.vue'
import type { BookingView } from '@/types'

const props = withDefaults(
  defineProps<{ booking: BookingView; align?: 'start' | 'end' }>(),
  { align: 'start' },
)
defineEmits<{ confirm: []; complete: []; edit: []; cancel: [] }>()

const status = computed(() => props.booking.status.toUpperCase())
</script>
