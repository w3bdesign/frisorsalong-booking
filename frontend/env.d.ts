/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend API. Defaults to same-origin `/api`. */
  readonly VITE_API_URL?: string
  /** Shop code sent with public walk-in requests. Defaults to the seeded demo shop. */
  readonly VITE_SHOP_CODE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
