# Frontend

Vue 3 + Pinia + Vue Router + Tailwind CSS 4, built with Vite.

One app serves three audiences:

| Path | What |
| --- | --- |
| `/`, `/booking`, `/payment`, `/payment/return` | Customer booking and payment (`src/features/customer`) |
| `/tv-display` | Full-screen waiting queue for the salon TV |
| `/admin/*` | Staff panel, lazy-loaded (`src/features/admin`) |

```bash
pnpm install
pnpm dev             # http://localhost:5173, proxies /api to http://localhost:3000
pnpm type-check
pnpm lint:check
pnpm test:coverage   # Vitest, 100% coverage enforced
pnpm build-only
```

Configuration: see `.env.example` (`VITE_API_URL`, `VITE_SHOP_CODE`). See the
[root README](../README.md) for the full setup.
