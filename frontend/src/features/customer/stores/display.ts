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
  customerName: string
  estimatedTime: number
  /** The employee the customer waits for. */
  assignedTo: string
}

/** `GET /api/bookings/upcoming/count`: one estimate shared by the front page, the form and the TV. */
interface QueueResponse {
  count: number
  customers: {
    firstName: string
    estimatedWaitingTime: number
    employeeId: string
  }[]
  staff: { id: string; firstName: string }[]
  estimatedWaitForNewCustomer: number | null
}

/** Colours for the staff on the TV, in the order the API lists them. */
const STAFF_COLORS = ['bg-sky-400', 'bg-fuchsia-400', 'bg-amber-400', 'bg-emerald-400', 'bg-rose-400', 'bg-violet-400']
/** A customer whose employee has gone off duty. */
const OFF_DUTY_COLOR = 'bg-gray-400'

export const useDisplayStore = defineStore('display', () => {
  // The staff working now, from the API.
  const employees = ref<Employee[]>([])
  /** Minutes a customer joining now would wait; null until loaded or when nobody is working. */
  const estimatedWaitForNewCustomer = ref<number | null>(null)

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

  // "Ledig" when someone working has nobody in line; null while unknown.
  const hasAvailableSlot = computed(() => {
    if (isLoading.value || waitingCount.value === null) return null
    return estimatedWaitForNewCustomer.value === 0
  })

  const colorOf = (employeeId: string): string =>
    employees.value.find((employee) => employee.id === employeeId)?.color ?? OFF_DUTY_COLOR

  const updateLastUpdate = () => {
    lastUpdate.value = new Date()
  }

  const generateWaitingSlots = (customers: QueueResponse['customers']): WaitingSlot[] =>
    customers.map((customer, index) => ({
      id: `slot-${String(index + 1)}`,
      customerName: customer.firstName,
      estimatedTime: customer.estimatedWaitingTime,
      assignedTo: customer.employeeId,
    }))

  const fetchWaitingSlots = async (forceRefresh = false) => {
    // Return cached data if it's still fresh
    if (!forceRefresh && !shouldRefetch() && waitingSlots.value.length > 0) {
      return
    }

    try {
      isLoading.value = true
      error.value = null

      const response = await api.get<QueueResponse>('/bookings/upcoming/count')

      waitingCount.value = response.data.count
      estimatedWaitForNewCustomer.value = response.data.estimatedWaitForNewCustomer
      employees.value = response.data.staff.map((member, index) => ({
        id: member.id,
        name: member.firstName,
        color: STAFF_COLORS[index % STAFF_COLORS.length],
        isActive: true,
      }))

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
      estimatedWaitForNewCustomer.value = null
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
    estimatedWaitForNewCustomer,
    colorOf,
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
