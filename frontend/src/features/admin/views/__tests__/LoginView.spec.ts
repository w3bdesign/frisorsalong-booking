import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import LoginView from '../LoginView.vue'
import { useAuthStore } from '../../stores/auth'

const push = vi.fn()

vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

function mountLogin() {
  const pinia = createTestingPinia({ createSpy: vi.fn })
  const authStore = useAuthStore(pinia)
  const wrapper = mount(LoginView, { global: { plugins: [pinia] } })
  return { wrapper, authStore }
}

describe('LoginView', () => {
  beforeEach(() => vi.clearAllMocks())

  it('requires email and password', async () => {
    const { wrapper, authStore } = mountLogin()

    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('#email-error').text()).toBe('E-postadresse er påkrevd')
    expect(wrapper.find('#password-error').text()).toBe('Passord er påkrevd')
    expect(authStore.login).not.toHaveBeenCalled()
  })

  it('rejects an invalid email address', async () => {
    const { wrapper, authStore } = mountLogin()

    await wrapper.find('#email').setValue('ikke-en-epost')
    await wrapper.find('#password').setValue('hemmelig')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('#email-error').text()).toBe('Vennligst skriv inn en gyldig e-postadresse')
    expect(wrapper.find('#password-error').exists()).toBe(false)
    expect(authStore.login).not.toHaveBeenCalled()
  })

  it('logs in and navigates to the dashboard', async () => {
    const { wrapper, authStore } = mountLogin()
    vi.mocked(authStore.login).mockResolvedValue(true)

    await wrapper.find('#email').setValue('admin@example.com')
    await wrapper.find('#password').setValue('hemmelig')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(authStore.login).toHaveBeenCalledWith({
      email: 'admin@example.com',
      password: 'hemmelig',
    })
    expect(push).toHaveBeenCalledWith({ name: 'admin-dashboard' })
    expect(wrapper.find('#email-error').exists()).toBe(false)
  })

  it('stays on the page when login fails and shows the store error', async () => {
    const { wrapper, authStore } = mountLogin()
    vi.mocked(authStore.login).mockImplementation(() => {
      authStore.error = 'Feil e-postadresse eller passord'
      return Promise.resolve(false)
    })

    await wrapper.find('#email').setValue('admin@example.com')
    await wrapper.find('#password').setValue('feil')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(push).not.toHaveBeenCalled()
    expect(wrapper.find('[aria-live="polite"]').text()).toBe('Feil e-postadresse eller passord')
  })

  it('disables the button while logging in', async () => {
    const { wrapper, authStore } = mountLogin()
    authStore.isLoading = true
    await wrapper.vm.$nextTick()

    const button = wrapper.find('button[type="submit"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.text()).toBe('Logger inn...')
  })

  it('shows the login label when idle', () => {
    const { wrapper } = mountLogin()

    expect(wrapper.find('button[type="submit"]').text()).toBe('Logg inn')
    expect(wrapper.text()).toContain('Admin Kontrollpanel')
  })

  it('flags invalid fields and links them to their error messages', async () => {
    const { wrapper } = mountLogin()
    const email = () => wrapper.find('#email')

    expect(email().attributes('aria-invalid')).toBe('false')
    expect(email().attributes('aria-describedby')).toBeUndefined()

    await wrapper.find('form').trigger('submit')

    expect(email().attributes('aria-invalid')).toBe('true')
    expect(email().attributes('aria-describedby')).toBe('email-error')
    expect(wrapper.find('#password').attributes('aria-describedby')).toBe('password-error')
    expect(wrapper.find('form').attributes('aria-labelledby')).toBe('login-title')
  })
})
