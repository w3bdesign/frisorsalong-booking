import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '@/lib/api'
import { SHOP_CODE } from '@/lib/env'
import { extractErrorMessage } from '@/lib/errors'
import { createAttemptKeys } from '@/lib/idempotency'

export type QueueStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show' | 'awaiting_payment'

/** A customer's place in today's queue, from `POST /api/queue` and `GET /api/queue/:id`. */
export interface QueueTicket {
  id: string
  firstName: string
  serviceName: string
  status: QueueStatus
  /** 1 = next in line; null once the customer has left the queue. */
  position: number | null
  estimatedWaitingTime: number | null
}

export interface JoinQueueParams {
  serviceId: string
  firstName: string
  phoneNumber?: string
}

/** Walk-ins who pay at the counter join the queue here (PAYMENT_MODE=in_salon). */
export const useQueueStore = defineStore('queue', () => {
  const ticket = ref<QueueTicket | null>(null)
  const isJoining = ref(false)
  const error = ref<string | null>(null)
  // A retry after a timeout or server error reuses the key: no second place in the queue.
  const attemptKeys = createAttemptKeys()

  const joinQueue = async (params: JoinQueueParams): Promise<QueueTicket | null> => {
    isJoining.value = true
    error.value = null
    try {
      const response = await api.post<QueueTicket>('/queue', params, {
        headers: { 'X-Shop-Code': SHOP_CODE, 'Idempotency-Key': attemptKeys.keyFor(params) },
      })
      attemptKeys.settle()
      ticket.value = response.data
      return response.data
    } catch (err) {
      attemptKeys.settle(err)
      error.value = extractErrorMessage(err, 'Kunne ikke sette deg i køen. Prøv igjen.')
      return null
    } finally {
      isJoining.value = false
    }
  }

  const fetchTicket = async (id: string): Promise<void> => {
    try {
      const response = await api.get<QueueTicket>(`/queue/${id}`)
      ticket.value = response.data
      error.value = null
    } catch (err) {
      error.value = extractErrorMessage(err, 'Fant ikke plassen din i køen.')
    }
  }

  return { ticket, isJoining, error, joinQueue, fetchTicket }
})
