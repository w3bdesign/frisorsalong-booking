import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/lib/api'
import { useShopStatusStore, type ShopStatus } from '../shop-status'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }))
vi.mock('@/lib/env', () => ({ SHOP_CODE: 'SHOP123' }))
const mockGet = vi.mocked(api.get)

const status = { isOpen: false, acceptsWalkIns: false } as ShopStatus

describe('Shop status store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('loads the status with the shop code', async () => {
    mockGet.mockResolvedValueOnce({ data: status })
    const store = useShopStatusStore()

    await store.fetchStatus()

    expect(mockGet).toHaveBeenCalledWith('/shop/status', { headers: { 'X-Shop-Code': 'SHOP123' } })
    expect(store.status).toEqual(status)
  })

  it('keeps the last known status when a request fails', async () => {
    const store = useShopStatusStore()
    mockGet.mockResolvedValueOnce({ data: status }).mockRejectedValueOnce(new Error('offline'))

    await store.fetchStatus()
    await store.fetchStatus()

    expect(store.status).toEqual(status)
  })
})
