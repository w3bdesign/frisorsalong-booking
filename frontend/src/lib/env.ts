/** Base URL of the backend API. Same-origin /api by default; Vite proxies it in development. */
export const API_URL = import.meta.env.VITE_API_URL || '/api'

/** Shop code sent with public walk-in requests (validated by the backend ShopCodeGuard). */
export const SHOP_CODE = import.meta.env.VITE_SHOP_CODE || 'SHOP123'
