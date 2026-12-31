import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { AxiosError, type AxiosResponse } from 'axios'
import api from '@/lib/api'
import { useAuthStore } from '../../stores/auth'
import MfaView from '../MfaView.vue'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
const mockPost = vi.mocked(api.post)
const mockGet = vi.mocked(api.get)

const SETUP = { secret: 'MZXW6YTBOI', otpauthUrl: 'otpauth://totp/Salong:a?secret=MZXW6YTBOI' }

const user = (role: 'admin' | 'employee', mfaEnabled: boolean) => ({
  id: '1',
  email: 'a@b.no',
  firstName: 'A',
  lastName: 'B',
  role,
  mfaEnabled,
  setupRequired: role === 'admin' && !mfaEnabled ? ('mfa' as const) : null,
})

const refused = (message: string) =>
  new AxiosError('Bad Request', '400', undefined, undefined, {
    status: 400,
    data: { message },
  } as AxiosResponse)

const mountView = (role: 'admin' | 'employee' = 'admin', mfaEnabled = false) => {
  useAuthStore().user = user(role, mfaEnabled)
  return mount(MfaView)
}

const submit = async (wrapper: ReturnType<typeof mountView>, field: string, value: string) => {
  await wrapper.find(field).setValue(value)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('MfaView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('sets the app up: password, QR code, code, recovery codes', async () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('Administratorer må logge inn med en kode')

    mockPost.mockResolvedValueOnce({ data: SETUP })
    await submit(wrapper, '#mfa-password', 'passordet')
    expect(mockPost).toHaveBeenLastCalledWith('/auth/mfa/setup', { currentPassword: 'passordet' })
    expect(wrapper.find('img').attributes('src')).toMatch(/^data:image\/svg\+xml,%3Csvg/)
    expect(wrapper.find('[data-test="mfa-secret"]').text()).toBe(SETUP.secret)

    mockPost.mockResolvedValueOnce({ data: { token: 'new-token', recoveryCodes: ['AAAA-BBBB', 'CCCC-DDDD'] } })
    mockGet.mockResolvedValueOnce({ data: user('admin', true) })
    await submit(wrapper, '#mfa-code', '123456')
    expect(mockPost).toHaveBeenLastCalledWith('/auth/mfa/confirm', { code: '123456' })
    expect(wrapper.findAll('li').map((item) => item.text())).toEqual(['AAAA-BBBB', 'CCCC-DDDD'])
    expect(localStorage.getItem('admin_token')).toBe('new-token')
    expect(useAuthStore().user?.setupRequired).toBeNull()

    await wrapper.find('button').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'admin-dashboard' })
  })

  it('stays on the password step when the password is wrong', async () => {
    const wrapper = mountView('employee')
    expect(wrapper.text()).toContain('Beskytt kontoen')

    mockPost.mockRejectedValueOnce(refused('Det nåværende passordet er feil'))
    await submit(wrapper, '#mfa-password', 'feil')

    expect(wrapper.find('[role="alert"]').text()).toBe('Det nåværende passordet er feil')
    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('keeps the QR code when the code is wrong', async () => {
    const wrapper = mountView()
    mockPost.mockResolvedValueOnce({ data: SETUP })
    await submit(wrapper, '#mfa-password', 'passordet')
    mockPost.mockRejectedValueOnce(refused('Feil kode'))
    await submit(wrapper, '#mfa-code', '000000')

    expect(wrapper.find('[role="alert"]').text()).toBe('Feil kode')
    expect(wrapper.find('img').exists()).toBe(true)
  })

  it('still shows the recovery codes when the profile cannot be refreshed', async () => {
    const wrapper = mountView()
    mockPost.mockResolvedValueOnce({ data: SETUP })
    await submit(wrapper, '#mfa-password', 'passordet')
    mockPost.mockResolvedValueOnce({ data: { token: 't', recoveryCodes: ['AAAA-BBBB'] } })
    mockGet.mockRejectedValueOnce(new AxiosError('Network Error'))
    await submit(wrapper, '#mfa-code', '123456')

    expect(wrapper.findAll('li')).toHaveLength(1)
  })

  it('says "Sjekker..." while the code is checked', async () => {
    const wrapper = mountView()
    mockPost.mockResolvedValueOnce({ data: SETUP })
    await submit(wrapper, '#mfa-password', 'passordet')
    mockPost.mockReturnValueOnce(new Promise(() => undefined))
    await submit(wrapper, '#mfa-code', '123456')

    expect(wrapper.find('button').text()).toBe('Sjekker...')
    expect(wrapper.find('button').attributes('disabled')).toBeDefined()
  })

  it.each([
    ['employee' as const, 'Skriv inn passordet for å slå den av'],
    ['admin' as const, 'må du sette den opp på nytt'],
  ])('turns it off for an %s who enters the password', async (role, text) => {
    const wrapper = mountView(role, true)
    expect(wrapper.text()).toContain(text)
    expect(wrapper.find('button').text()).toBe('Slå av')

    mockPost.mockResolvedValueOnce({ data: undefined })
    mockGet.mockResolvedValueOnce({ data: user(role, false) })
    await submit(wrapper, '#mfa-password', 'passordet')

    expect(mockPost).toHaveBeenLastCalledWith('/auth/mfa/disable', { currentPassword: 'passordet' })
    expect(wrapper.find('button').text()).toBe('Kom i gang')
  })
})
