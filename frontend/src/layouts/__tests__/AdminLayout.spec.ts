import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { defineComponent } from 'vue'
import AdminLayout from '../AdminLayout.vue'
import { useAuthStore } from '@/features/admin/stores/auth'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const Page = (text: string) => defineComponent({ template: `<p class="page">${text}</p>` })

const makeRouter = (): Router =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admin/login', name: 'admin-login', component: Page('login') },
      { path: '/admin/dashboard', name: 'admin-dashboard', component: Page('dashboard') },
      { path: '/admin/bookings', name: 'admin-bookings', component: Page('bookings') },
      { path: '/admin/orders', name: 'admin-orders', component: Page('orders') },
      { path: '/admin/employees', name: 'admin-employees', component: Page('employees') },
      { path: '/admin/settings', name: 'admin-settings', component: Page('settings') },
      { path: '/admin/password', name: 'admin-password', component: Page('password') },
      { path: '/admin/mfa', name: 'admin-mfa', component: Page('mfa') },
    ],
  })

type Role = 'admin' | 'employee'

const mountLayout = async (auth: { isAuthenticated: boolean; role?: Role }, path = '/admin/dashboard') => {
  const router = makeRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(AdminLayout, {
    global: {
      plugins: [
        router,
        createTestingPinia({
          createSpy: vi.fn,
          stubActions: true,
          initialState: {
            auth: {
              isAuthenticated: auth.isAuthenticated,
              token: auth.isAuthenticated ? 'token' : null,
              user: auth.role
                ? { id: '1', email: 'a@b.no', firstName: 'A', lastName: 'B', role: auth.role }
                : null,
            },
          },
        }),
      ],
    },
  })
  await flushPromises()
  return { wrapper, router }
}

const desktopLabels = (wrapper: Awaited<ReturnType<typeof mountLayout>>['wrapper']) =>
  wrapper.findAll('.lg\\:flex a').map((a) => a.text())

describe('AdminLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('hides the navigation when logged out but still renders the page', async () => {
    const { wrapper } = await mountLayout({ isAuthenticated: false }, '/admin/login')
    expect(wrapper.find('nav').exists()).toBe(false)
    expect(wrapper.find('main .page').text()).toBe('login')
  })

  it('shows the employee tabs without "Ansatte" for employees', async () => {
    const { wrapper } = await mountLayout({ isAuthenticated: true, role: 'employee' })

    expect(wrapper.text()).toContain('Admin Kontrollpanel')
    expect(desktopLabels(wrapper)).toEqual(['Kontrollpanel', 'Bestillinger', 'Ordre', 'Passord', 'Totrinn'])
    expect(wrapper.find('[data-test="mobile-nav"]').findAll('a').map((a) => a.text())).toEqual([
      'Kontrollpanel',
      'Bestillinger',
      'Ordre',
      'Passord',
      'Totrinn',
    ])
  })

  it('adds the "Ansatte" and "Innstillinger" tabs for admins in both rows', async () => {
    const { wrapper } = await mountLayout({ isAuthenticated: true, role: 'admin' })

    expect(desktopLabels(wrapper)).toEqual(['Kontrollpanel', 'Bestillinger', 'Ordre', 'Ansatte', 'Innstillinger', 'Passord', 'Totrinn'])
    const mobile = wrapper.find('[data-test="mobile-nav"]').findAll('a')
    expect(mobile.map((a) => a.text())).toContain('Ansatte')
    expect(mobile.find((a) => a.text() === 'Ansatte')?.attributes('href')).toBe('/admin/employees')
    expect(mobile.find((a) => a.text() === 'Innstillinger')?.attributes('href')).toBe('/admin/settings')
  })

  it('highlights the current tab in both rows', async () => {
    const { wrapper } = await mountLayout({ isAuthenticated: true, role: 'admin' }, '/admin/orders')

    const desktop = wrapper.findAll('.lg\\:flex a')
    const current = desktop.filter((a) => a.attributes('aria-current') === 'page')
    expect(current.map((a) => a.text())).toEqual(['Ordre'])
    expect(current[0].classes()).toContain('border-primary-500')
    expect(desktop[0].classes()).toContain('border-transparent')

    const mobile = wrapper.find('[data-test="mobile-nav"]').findAll('a')
    const mobileCurrent = mobile.filter((a) => a.attributes('aria-current') === 'page')
    expect(mobileCurrent.map((a) => a.text())).toEqual(['Ordre'])
    expect(mobileCurrent[0].classes()).toContain('bg-primary-50')
    expect(mobile[0].classes()).toContain('text-gray-600')
  })

  it('logs out and goes to the login page', async () => {
    const { wrapper, router } = await mountLayout({ isAuthenticated: true, role: 'employee' })
    const authStore = useAuthStore()

    const logoutButton = wrapper.findAll('button').find((b) => b.text() === 'Logg ut')
    await logoutButton?.trigger('click')
    await flushPromises()

    expect(authStore.logout).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.name).toBe('admin-login')
    expect(wrapper.find('main .page').text()).toBe('login')
  })

  it('leaves the page <h1> to each view and offers a skip link to the main content', async () => {
    const { wrapper } = await mountLayout({ isAuthenticated: true, role: 'admin' })

    expect(wrapper.find('h1').exists()).toBe(false)
    expect(wrapper.find('nav').attributes('aria-label')).toBe('Adminmeny')
    const skip = wrapper.find('a[href="#admin-main"]')
    expect(skip.text()).toBe('Hopp til innhold')
    expect(wrapper.find('main#admin-main').exists()).toBe(true)
  })
})
