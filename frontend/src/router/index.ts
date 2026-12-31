import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import PublicLayout from '@/layouts/PublicLayout.vue'
import ServiceList from '@/features/customer/components/ServiceList.vue'
import { adminGuard } from './admin-guard'

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: PublicLayout,
    children: [
      { path: '', name: 'home', component: ServiceList },
      {
        path: 'booking',
        name: 'booking',
        component: () => import('@/features/customer/components/BookingForm.vue'),
      },
      {
        path: 'payment',
        name: 'payment',
        component: () => import('@/features/customer/components/PaymentForm.vue'),
      },
      {
        // A walk-in's place in the queue (pay in the salon); polls while they wait.
        path: 'queue/:id',
        name: 'queue-ticket',
        component: () => import('@/features/customer/views/QueueTicketView.vue'),
      },
      {
        path: 'personvern',
        name: 'privacy',
        component: () => import('@/features/customer/views/PrivacyView.vue'),
      },
      {
        // Where redirect-based payment providers send the customer back.
        path: 'payment/return',
        name: 'payment-return',
        component: () => import('@/features/customer/views/PaymentReturnView.vue'),
      },
    ],
  },
  {
    // Full-screen waiting-room display, rendered without the public header.
    path: '/tv-display',
    name: 'tv-display',
    component: () => import('@/features/customer/views/TVDisplayView.vue'),
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { admin: true },
    children: [
      { path: '', redirect: { name: 'admin-dashboard' } },
      {
        path: 'login',
        name: 'admin-login',
        component: () => import('@/features/admin/views/LoginView.vue'),
        meta: { requiresAuth: false },
      },
      {
        path: 'dashboard',
        name: 'admin-dashboard',
        component: () => import('@/features/admin/views/DashboardView.vue'),
      },
      {
        path: 'bookings',
        name: 'admin-bookings',
        component: () => import('@/features/admin/views/BookingsView.vue'),
      },
      {
        path: 'orders',
        name: 'admin-orders',
        component: () => import('@/features/admin/views/OrdersView.vue'),
      },
      {
        path: 'employees',
        name: 'admin-employees',
        component: () => import('@/features/admin/views/EmployeesView.vue'),
        meta: { requiresAdmin: true },
      },
      {
        path: 'password',
        name: 'admin-password',
        component: () => import('@/features/admin/views/PasswordView.vue'),
      },
      {
        path: 'mfa',
        name: 'admin-mfa',
        component: () => import('@/features/admin/views/MfaView.vue'),
      },
      {
        path: 'settings',
        name: 'admin-settings',
        component: () => import('@/features/admin/views/SettingsView.vue'),
        meta: { requiresAdmin: true },
      },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: { name: 'home' } },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach(adminGuard)

export default router
