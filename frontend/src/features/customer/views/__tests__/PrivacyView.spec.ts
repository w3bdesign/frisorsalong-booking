import { beforeEach, describe, it, expect, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/lib/api'
import PrivacyView from '../PrivacyView.vue'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }))
const mockGet = vi.mocked(api.get)

const mountView = async () => {
  const wrapper = mount(PrivacyView, { global: { stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
  return wrapper
}

describe('PrivacyView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('explains what is stored, why, who sees it, for how long and the customer’s rights', async () => {
    mockGet.mockResolvedValueOnce({ data: { privacyContact: 'Klipp AS, post@klipp.no' } })
    const wrapper = await mountView()

    expect(wrapper.find('h1').text()).toBe('Personvern')
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual([
      'Hva vi lagrer',
      'Hvorfor',
      'Hvem som får se dem',
      'Hvor lenge',
      'Dine rettigheter',
    ])
    expect(wrapper.text()).toContain('Etter 30 dager')
    expect(wrapper.text()).toContain('artikkel 6')
    expect(wrapper.find('[data-test="privacy-contact"]').text()).toBe('Kontakt: Klipp AS, post@klipp.no')
    expect(wrapper.find('a[href="https://www.datatilsynet.no/"]').text()).toBe('Datatilsynet')
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe('/')
  })

  it.each([
    ['is empty', () => mockGet.mockResolvedValueOnce({ data: { privacyContact: '' } })],
    ['cannot be loaded', () => mockGet.mockRejectedValueOnce(new Error('offline'))],
  ])('points to the salon when the contact %s', async (_case, answer) => {
    answer()
    const wrapper = await mountView()
    expect(wrapper.find('[data-test="privacy-contact"]').text()).toBe('Spør i salongen.')
  })
})
