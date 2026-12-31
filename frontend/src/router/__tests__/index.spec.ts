import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { Component } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { adminGuard } from '../admin-guard'
import router, { routes } from '../index'
import PublicLayout from '@/layouts/PublicLayout.vue'
import ServiceList from '@/features/customer/components/ServiceList.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'
import BookingForm from '@/features/customer/components/BookingForm.vue'
import PaymentForm from '@/features/customer/components/PaymentForm.vue'
import PaymentReturnView from '@/features/customer/views/PaymentReturnView.vue'
import QueueTicketView from '@/features/customer/views/QueueTicketView.vue'
import PrivacyView from '@/features/customer/views/PrivacyView.vue'
import TVDisplayView from '@/features/customer/views/TVDisplayView.vue'
import LoginView from '@/features/admin/views/LoginView.vue'
import DashboardView from '@/features/admin/views/DashboardView.vue'
import BookingsView from '@/features/admin/views/BookingsView.vue'
import OrdersView from '@/features/admin/views/OrdersView.vue'
import EmployeesView from '@/features/admin/views/EmployeesView.vue'
import MfaView from '@/features/admin/views/MfaView.vue'
import PasswordView from '@/features/admin/views/PasswordView.vue'
import SettingsView from '@/features/admin/views/SettingsView.vue'

vi.mock('../admin-guard', () => ({ adminGuard: vi.fn(() => true) }))
vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

type Loader = () => Promise<{ default: Component }>

/** Flattens the route table into name → record. */
const byName = (records: RouteRecordRaw[]): Map<string, RouteRecordRaw> => {
  const result = new Map<string, RouteRecordRaw>()
  for (const record of records) {
    if (typeof record.name === 'string') result.set(record.name, record)
    if (record.children) byName(record.children).forEach((child, name) => result.set(name, child))
  }
  return result
}

const load = async (record: RouteRecordRaw | undefined): Promise<Component> => {
  const component = (record as { component: Component | Loader }).component
  return (await (component as Loader)()).default
}

describe('router', () => {
  const named = byName(routes)

  beforeEach(() => {
    vi.mocked(adminGuard).mockClear()
  })

  it('renders the public pages inside the public layout', () => {
    const root = routes.find((r) => r.path === '/')
    expect(root?.component).toBe(PublicLayout)
    expect(named.get('home')?.component).toBe(ServiceList)
  })

  it.each([
    ['booking', BookingForm],
    ['payment', PaymentForm],
    ['payment-return', PaymentReturnView],
    ['queue-ticket', QueueTicketView],
    ['privacy', PrivacyView],
    ['tv-display', TVDisplayView],
    ['admin-login', LoginView],
    ['admin-dashboard', DashboardView],
    ['admin-bookings', BookingsView],
    ['admin-orders', OrdersView],
    ['admin-employees', EmployeesView],
    ['admin-settings', SettingsView],
    ['admin-password', PasswordView],
    ['admin-mfa', MfaView],
  ])('lazy-loads the %s route component', async (name, expected) => {
    await expect(load(named.get(name))).resolves.toBe(expected)
  })

  it('lazy-loads the admin layout and marks its subtree as admin', async () => {
    const admin = routes.find((r) => r.path === '/admin')
    expect(admin?.meta).toEqual({ admin: true })
    await expect(load(admin)).resolves.toBe(AdminLayout)
  })

  it('marks the login page as public and employees as admin-only', () => {
    expect(named.get('admin-login')?.meta).toEqual({ requiresAuth: false })
    expect(named.get('admin-employees')?.meta).toEqual({ requiresAdmin: true })
  })

  it('resolves paths to the expected named routes', () => {
    expect(router.resolve('/').name).toBe('home')
    expect(router.resolve('/booking').name).toBe('booking')
    expect(router.resolve('/payment/return').name).toBe('payment-return')
    expect(router.resolve('/tv-display').name).toBe('tv-display')
    expect(router.resolve('/personvern').name).toBe('privacy')
    expect(router.resolve('/admin/employees').meta).toMatchObject({ admin: true, requiresAdmin: true })
  })

  it('redirects /admin to the dashboard and unknown paths home', async () => {
    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('admin-dashboard')

    await router.push('/finnes-ikke')
    expect(router.currentRoute.value.name).toBe('home')
  })

  it('runs adminGuard before every navigation', async () => {
    await router.push('/tv-display')
    expect(adminGuard).toHaveBeenCalled()
    const [to] = vi.mocked(adminGuard).mock.calls.at(-1) ?? []
    expect(to?.name).toBe('tv-display')
  })
})
