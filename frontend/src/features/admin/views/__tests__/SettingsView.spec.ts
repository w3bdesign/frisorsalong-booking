import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/lib/api'
import SettingsView from '../SettingsView.vue'
import type { ShopSettings } from '../../stores/settings'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }))
const mockGet = vi.mocked(api.get)
const mockPut = vi.mocked(api.put)

const settings = (): ShopSettings => ({
  shopName: 'Frisørsalong',
  dailyBookingLimit: 100,
  lastJoinMinutesBeforeClose: 30,
  openingHours: {
    monday: { open: '09:00', close: '17:00' },
    tuesday: { open: '09:00', close: '17:00' },
    wednesday: { open: '09:00', close: '17:00' },
    thursday: { open: '09:00', close: '17:00' },
    friday: { open: '09:00', close: '17:00' },
    saturday: { open: '10:00', close: '15:00' },
    sunday: null,
  },
  closedDates: ['2026-12-25'],
  privacyContact: '',
})

const sentBody = (): ShopSettings => mockPut.mock.calls[0][1] as ShopSettings

async function mountLoaded() {
  mockGet.mockResolvedValueOnce({ data: settings() })
  const wrapper = mount(SettingsView)
  await flushPromises()
  return wrapper
}

describe('SettingsView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('shows a loading state, then the form with Norwegian day names', async () => {
    mockGet.mockReturnValueOnce(new Promise(() => undefined))
    const loading = mount(SettingsView)
    await flushPromises()
    expect(loading.find('output').text()).toBe('Henter innstillinger...')

    const wrapper = await mountLoaded()
    expect((wrapper.find('#settings-shop-name').element as HTMLInputElement).value).toBe('Frisørsalong')
    expect(wrapper.find('[data-test="day-monday"]').text()).toContain('Mandag')
    expect(wrapper.find('[data-test="day-sunday"]').text()).toContain('Stengt')
    expect(wrapper.find('[data-test="closed-dates"]').text()).toContain('fredag 25. desember 2026')
  })

  it('shows an error when the settings cannot be loaded', async () => {
    mockGet.mockRejectedValueOnce(new Error('Ingen tilgang'))
    const wrapper = mount(SettingsView)
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toBe('Ingen tilgang')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('opens and closes days, edits closed dates, and saves everything at once', async () => {
    const wrapper = await mountLoaded()

    await wrapper.find('[data-test="day-sunday"] input[type="checkbox"]').setValue(true)
    await wrapper.find('[data-test="day-monday"] input[type="checkbox"]').setValue(false)
    await wrapper.find('[data-test="day-saturday"] input[aria-label="Lørdag stenger"]').setValue('16:00')
    await wrapper.find('[data-test="day-saturday"] input[aria-label="Lørdag åpner"]').setValue('11:00')
    await wrapper.find('#settings-shop-name').setValue('  Klipp & Stell  ')
    await wrapper.find('#settings-daily-limit').setValue('80')
    await wrapper.find('#settings-last-join').setValue('15')
    await wrapper.find('#settings-privacy-contact').setValue(' Klipp AS, post@klipp.no ')

    await wrapper.find('[aria-label="Fjern fredag 25. desember 2026"]').trigger('click')
    expect(wrapper.text()).toContain('Ingen stengte dager lagt inn.')
    const dateInput = wrapper.find('#settings-new-closed-date')
    await dateInput.setValue('2026-12-31')
    const addButton = wrapper.findAll('button').find((b) => b.text() === 'Legg til')
    await addButton?.trigger('click')
    await dateInput.setValue('2026-12-24')
    await addButton?.trigger('click')
    expect((dateInput.element as HTMLInputElement).value).toBe('')

    mockPut.mockImplementationOnce((_url, body) => Promise.resolve({ data: body }))
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(sentBody().privacyContact).toBe('Klipp AS, post@klipp.no')
    expect(sentBody().openingHours.sunday).toEqual({ open: '09:00', close: '17:00' })
    expect(sentBody().openingHours.monday).toBeNull()
    expect(sentBody().openingHours.saturday).toEqual({ open: '11:00', close: '16:00' })
    expect(sentBody()).toMatchObject({ shopName: 'Klipp & Stell', dailyBookingLimit: 80, lastJoinMinutesBeforeClose: 15 })
    expect(sentBody().closedDates).toEqual(['2026-12-24', '2026-12-31'])
    expect(wrapper.find('output').text()).toBe('Innstillingene er lagret.')
  })

  it('shows the server message when saving fails', async () => {
    const wrapper = await mountLoaded()
    mockPut.mockRejectedValueOnce(new Error('Fredag: Åpningstiden må være før stengetiden'))

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toBe('Fredag: Åpningstiden må være før stengetiden')
    expect(wrapper.find('output').text()).toBe('')
  })
})
