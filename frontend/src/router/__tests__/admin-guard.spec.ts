import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { RouteLocationNormalized, RouteMeta } from 'vue-router'
import { useAuthStore } from '@/features/admin/stores/auth'
import { adminGuard } from '../admin-guard'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const route = (meta: RouteMeta): RouteLocationNormalized =>
  ({ meta, path: '/x', name: 'x', params: {}, query: {}, hash: '', fullPath: '/x', matched: [], redirectedFrom: undefined })

type Role = 'admin' | 'employee'
const user = (role: Role) => ({ id: '1', email: 'a@b.no', firstName: 'A', lastName: 'B', role })

describe('adminGuard', () => {
  let authStore: ReturnType<typeof useAuthStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    authStore = useAuthStore()
  })

  it('lets public routes through without touching the session', async () => {
    const checkAuth = vi.spyOn(authStore, 'checkAuth')
    await expect(adminGuard(route({}))).resolves.toBe(true)
    expect(checkAuth).not.toHaveBeenCalled()
  })

  describe('login page (requiresAuth: false)', () => {
    it('shows the login page to anonymous users', async () => {
      authStore.isAuthenticated = false
      await expect(adminGuard(route({ admin: true, requiresAuth: false }))).resolves.toBe(true)
    })

    it('sends logged-in users to the dashboard', async () => {
      authStore.isAuthenticated = true
      await expect(adminGuard(route({ admin: true, requiresAuth: false }))).resolves.toEqual({
        name: 'admin-dashboard',
      })
    })
  })

  describe('protected admin routes', () => {
    it('redirects to login when the session is invalid', async () => {
      vi.spyOn(authStore, 'checkAuth').mockResolvedValue(false)
      await expect(adminGuard(route({ admin: true }))).resolves.toEqual({ name: 'admin-login' })
    })

    it('allows authenticated users', async () => {
      vi.spyOn(authStore, 'checkAuth').mockResolvedValue(true)
      authStore.user = user('employee')
      await expect(adminGuard(route({ admin: true }))).resolves.toBe(true)
    })

    it.each([
      ['password' as const, 'admin-password'],
      ['mfa' as const, 'admin-mfa'],
    ])('keeps the user on the %s page until the setup is done', async (setupRequired, page) => {
      vi.spyOn(authStore, 'checkAuth').mockResolvedValue(true)
      authStore.user = { ...user('admin'), setupRequired }
      await expect(adminGuard(route({ admin: true }))).resolves.toEqual({ name: page })
      await expect(adminGuard({ ...route({ admin: true }), name: page })).resolves.toBe(true)
    })

    it('redirects employees away from admin-only routes', async () => {
      vi.spyOn(authStore, 'checkAuth').mockResolvedValue(true)
      authStore.user = user('employee')
      await expect(adminGuard(route({ admin: true, requiresAdmin: true }))).resolves.toEqual({
        name: 'admin-dashboard',
      })
    })

    it('allows admins on admin-only routes', async () => {
      vi.spyOn(authStore, 'checkAuth').mockResolvedValue(true)
      authStore.user = user('admin')
      await expect(adminGuard(route({ admin: true, requiresAdmin: true }))).resolves.toBe(true)
    })
  })
})
