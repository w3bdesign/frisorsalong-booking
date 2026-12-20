import axios, { AxiosError } from 'axios'
import router from '@/router'
import { API_URL } from './env'

/**
 * Pre-configured axios instance for all API calls.
 * - Attaches the admin auth token from localStorage when present
 * - On 401 from an admin page, clears the session and redirects to the admin login
 */
const api = axios.create({ baseURL: API_URL })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('admin_token')
      if (router.currentRoute.value.meta.admin) {
        void router.push({ name: 'admin-login' })
      }
    }
    return Promise.reject(error)
  },
)

export default api
