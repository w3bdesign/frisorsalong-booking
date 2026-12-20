import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import router from '@/router'
import api from '../api'

vi.mock('@/router', () => ({
  default: { currentRoute: { value: { meta: {} } }, push: vi.fn() },
}))

interface MockRouter { currentRoute: { value: { meta: { admin?: boolean } } }; push: ReturnType<typeof vi.fn> }
const mockRouter = router as unknown as MockRouter

const respond = (config: InternalAxiosRequestConfig, status: number, data: unknown = {}): AxiosResponse => ({
  data,
  status,
  statusText: '',
  headers: {},
  config,
})

/** Adapter stub: returns the given status; axios rejects non-2xx via validateStatus. */
const adapterReturning = (status: number) =>
  vi.fn<AxiosAdapter>((config) => {
    const response = respond(config, status, { ok: status < 400 })
    if (status >= 400) {
      return Promise.reject(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, undefined, response),
      )
    }
    return Promise.resolve(response)
  })

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    mockRouter.currentRoute.value.meta = {}
  })

  it('uses the configured API base URL', () => {
    expect(api.defaults.baseURL).toBe('/api')
  })

  describe('request interceptor', () => {
    it('attaches the admin token as a bearer header', async () => {
      localStorage.setItem('admin_token', 'secret-token')
      const adapter = adapterReturning(200)
      api.defaults.adapter = adapter

      const response = await api.get('/bookings')

      expect(response.data).toEqual({ ok: true })
      const config = adapter.mock.calls[0][0]
      expect(config.headers.Authorization).toBe('Bearer secret-token')
    })

    it('sends no Authorization header without a token', async () => {
      const adapter = adapterReturning(200)
      api.defaults.adapter = adapter

      await api.get('/services')

      const config = adapter.mock.calls[0][0]
      expect(config.headers.Authorization).toBeUndefined()
    })
  })

  describe('response interceptor', () => {
    it('clears the session and redirects to login on 401 from an admin page', async () => {
      localStorage.setItem('admin_token', 'expired')
      mockRouter.currentRoute.value.meta = { admin: true }
      api.defaults.adapter = adapterReturning(401)

      await expect(api.get('/orders')).rejects.toMatchObject({ response: { status: 401 } })

      expect(localStorage.getItem('admin_token')).toBeNull()
      expect(mockRouter.push).toHaveBeenCalledWith({ name: 'admin-login' })
    })

    it('clears the token but stays put on 401 from a public page', async () => {
      localStorage.setItem('admin_token', 'expired')
      api.defaults.adapter = adapterReturning(401)

      await expect(api.get('/services')).rejects.toBeInstanceOf(AxiosError)

      expect(localStorage.getItem('admin_token')).toBeNull()
      expect(mockRouter.push).not.toHaveBeenCalled()
    })

    it('passes other errors through untouched', async () => {
      localStorage.setItem('admin_token', 'valid')
      mockRouter.currentRoute.value.meta = { admin: true }
      api.defaults.adapter = adapterReturning(500)

      await expect(api.get('/orders')).rejects.toMatchObject({ response: { status: 500 } })

      expect(localStorage.getItem('admin_token')).toBe('valid')
      expect(mockRouter.push).not.toHaveBeenCalled()
    })

    it('passes errors without a response through untouched', async () => {
      localStorage.setItem('admin_token', 'valid')
      api.defaults.adapter = vi.fn<AxiosAdapter>(() =>
        Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK')),
      )

      await expect(api.get('/orders')).rejects.toMatchObject({ code: 'ERR_NETWORK' })
      expect(localStorage.getItem('admin_token')).toBe('valid')
    })
  })
})
