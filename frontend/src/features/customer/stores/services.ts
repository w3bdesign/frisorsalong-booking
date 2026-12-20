import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '@/lib/api'
import { extractErrorMessage } from '@/lib/errors'

export interface Service {
  id: string
  name: string
  description: string
  duration: number
  price: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export const useServicesStore = defineStore('services', () => {
  // Initialize state
  const services = ref<Service[]>([])
  const isLoading = ref(true)  // Initialize as true
  const error = ref<string | null>(null)
  const selectedService = ref<Service | null>(null)

  const fetchServices = async () => {
    try {
      const response = await api.get<Service[]>('/services')
      services.value = response.data
    } catch (err) {
      error.value = extractErrorMessage(err, 'Kunne ikke hente tjenester')
      services.value = []
    } finally {
      isLoading.value = false
    }
  }

  const selectService = (service: Service) => {
    selectedService.value = service
  }

  const clearSelection = () => {
    selectedService.value = null
  }

  // Schedule the initial fetch on next microtask tick
  queueMicrotask(() => {
    void fetchServices()
  })

  return {
    services,
    isLoading,
    error,
    selectedService,
    fetchServices,
    selectService,
    clearSelection,
  }
})
