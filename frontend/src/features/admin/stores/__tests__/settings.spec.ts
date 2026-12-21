import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/lib/api'
import { useSettingsStore, type ShopSettings } from '../settings'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }))
const mockGet = vi.mocked(api.get)
const mockPut = vi.mocked(api.put)

const settings = { shopName: 'Frisørsalong', closedDates: [] } as unknown as ShopSettings

describe('Settings store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('loads the settings', async () => {
    mockGet.mockResolvedValueOnce({ data: settings })
    const store = useSettingsStore()

    await store.fetchSettings()

    expect(mockGet).toHaveBeenCalledWith('/shop/settings')
    expect(store.settings).toEqual(settings)
    expect(store.loading).toBe(false)
  })

  it('shows a Norwegian error when loading fails', async () => {
    mockGet.mockRejectedValueOnce(new Error('offline'))
    const store = useSettingsStore()

    await store.fetchSettings()

    expect(store.error).toBe('offline')
  })

  it('saves and keeps what the server answered', async () => {
    const saved = { ...settings, shopName: 'Ny' }
    mockPut.mockResolvedValueOnce({ data: saved })
    const store = useSettingsStore()

    await expect(store.saveSettings(settings)).resolves.toEqual(saved)

    expect(mockPut).toHaveBeenCalledWith('/shop/settings', settings)
    expect(store.settings).toEqual(saved)
    expect(store.saving).toBe(false)
  })

  it('reports a failed save', async () => {
    mockPut.mockRejectedValueOnce(new Error('Fredag: Åpningstiden må være før stengetiden'))
    const store = useSettingsStore()

    await expect(store.saveSettings(settings)).resolves.toBeNull()
    expect(store.error).toBe('Fredag: Åpningstiden må være før stengetiden')
  })
})
