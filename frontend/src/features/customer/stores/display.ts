import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/lib/api'

export interface Employee {
  id: string
  name: string
  color: string
  isActive: boolean
}

export interface WaitingSlot {
  id: string
  customerName?: string
  estimatedTime?: number
  assignedTo?: string
}

interface QueueResponse {
  count: number
  customers: Array<{
    firstName: string
    estimatedWaitingTime: number
  }>
}

export const useDisplayStore = defineStore('display', () => {
  // Keep employees hardcoded as per requirements
  const employees = ref<Employee[]>([
    {
      id: '1',
      name: 'Gladys',
      color: 'bg-sky-400',
      isActive: true,
    },
    {
      id: '2',
      name: 'Veronika',
      color: 'bg-fuchsia-400',
      isActive: true,
    },
  ])

  const waitingSlots = ref<WaitingSlot[]>([])
  const lastUpdate = ref(new Date())
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const lastFetched = ref<number | null>(null)
  const waitingCount = ref<number | null>(null)

  const CACHE_DURATION = 30000 // 30 seconds

  // A plain function, not a computed: Date.now() is not reactive, so a computed
  // would cache its first answer and the poll would never refresh the queue.
  const shouldRefetch = (): boolean => {
    if (!lastFetched.value) return true
    return Date.now() - lastFetched.value > CACHE_DURATION
  }

  const activeEmployees = computed(() => {
    return employees.value.filter((emp) => emp.isActive)
  })

  // Check if any slots are available based on waiting count
  const hasAvailableSlot = computed(() => {
    // If we're loading or don't have a count yet, return null
    if (isLoading.value || waitingCount.value === null) return null
    return waitingCount.value < activeEmployees.value.length
  })

  const updateLastUpdate = () => {
    lastUpdate.value = new Date()
  }

  const generateWaitingSlots = (
    customers: Array<{ firstName: string; estimatedWaitingTime: number }>,
  ) => {
    return customers.map((customer, index) => ({
      id: `slot-${index + 1}`,
      customerName: customer.firstName,
      estimatedTime: customer.estimatedWaitingTime,
      assignedTo: employees.value[index % employees.value.length].id,
    }))
  }

  const fetchWaitingSlots = async (forceRefresh = false) => {
    // Return cached data if it's still fresh
    if (!forceRefresh && !shouldRefetch() && waitingSlots.value.length > 0) {
      return
    }

    try {
      isLoading.value = true
      error.value = null

      const response = await api.get<QueueResponse>('/bookings/upcoming/count')

      // Update the waiting count
      waitingCount.value = response.data.count

      // Generate slots based on actual customers
      waitingSlots.value = generateWaitingSlots(response.data.customers)

      lastFetched.value = Date.now()
      updateLastUpdate()
    } catch (err) {
      console.error('Error fetching waiting slots:', err)
      error.value = 'Kunne ikke hente venteliste'
      // Ensure waitingSlots is always an array even on error
      waitingSlots.value = []
      waitingCount.value = null
    } finally {
      isLoading.value = false
    }
  }

  // Start polling for updates
  let pollInterval: number | null = null

  const startPolling = () => {
    if (pollInterval) {
      return
    }

    // Initial fetch
    void fetchWaitingSlots()

    // Then poll every 30 seconds. Each tick lands right at the edge of the cache
    // window, so it must force a refresh or it would keep serving stale data.
    pollInterval = window.setInterval(() => {
      void fetchWaitingSlots(true)
    }, CACHE_DURATION)
  }

  const stopPolling = () => {
    if (pollInterval) {
      clearInterval(pollInterval)
      pollInterval = null
    }
  }

  // Cleanup function to be called when component unmounts
  const cleanup = () => {
    stopPolling()
  }

  return {
    employees,
    waitingSlots,
    lastUpdate,
    activeEmployees,
    hasAvailableSlot,
    isLoading,
    error,
    waitingCount,
    shouldRefetch,
    fetchWaitingSlots,
    updateLastUpdate,
    startPolling,
    stopPolling,
    cleanup,
  }
})
