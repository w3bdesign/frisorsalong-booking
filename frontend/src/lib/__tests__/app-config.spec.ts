import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import { getPaymentMode, resetAppConfig } from '../app-config'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }))
const mockGet = vi.mocked(api.get)

describe('getPaymentMode', () => {
  beforeEach(() => {
    resetAppConfig()
    vi.clearAllMocks()
  })

  it('asks the API once per page load', async () => {
    mockGet.mockResolvedValue({ data: { paymentMode: 'in_salon' } })

    await expect(getPaymentMode()).resolves.toBe('in_salon')
    await expect(getPaymentMode()).resolves.toBe('in_salon')
    expect(mockGet).toHaveBeenCalledTimes(1)
    expect(mockGet).toHaveBeenCalledWith('/config')
  })

  it('tries again after a failed request', async () => {
    mockGet.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { paymentMode: 'online' } })

    await expect(getPaymentMode()).rejects.toThrow('offline')
    await expect(getPaymentMode()).resolves.toBe('online')
    expect(mockGet).toHaveBeenCalledTimes(2)
  })
})
