import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'
import { useAuthStore } from '@/features/admin/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    /** Set on the /admin parent route; children inherit it. */
    admin?: boolean
    /** Admin routes require a login unless this is explicitly false. */
    requiresAuth?: boolean
    /** Only the admin role (not employees) may open the route. */
    requiresAdmin?: boolean
  }
}

/**
 * Global navigation guard. Public routes pass straight through; admin routes
 * require a valid session, and admin-only routes require the admin role.
 */
export async function adminGuard(
  to: RouteLocationNormalized,
): Promise<true | RouteLocationRaw> {
  if (!to.meta.admin) return true

  const authStore = useAuthStore()

  if (to.meta.requiresAuth === false) {
    // Already logged in: skip the login page.
    return authStore.isAuthenticated ? { name: 'admin-dashboard' } : true
  }

  const isAuthenticated = await authStore.checkAuth()
  if (!isAuthenticated) return { name: 'admin-login' }

  if (to.meta.requiresAdmin && !authStore.isAdmin) {
    return { name: 'admin-dashboard' }
  }

  return true
}
