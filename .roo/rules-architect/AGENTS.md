# Project Architecture Rules (Non-Obvious Only)

See the root `AGENTS.md` for the full guide. Architecture points that are easy to get wrong:

## Shops and Payments
- Public requests are scoped to a shop by the `x-shop-code` header (`ShopCodeGuard`), which also enforces a daily booking limit per shop.
- Customers join the queue only by paying (`POST /api/payments`); bookings start as `awaiting_payment` and are confirmed when the payment is captured.
- Payment providers sit behind the `PaymentProvider` interface (`backend/src/payments/`); a real provider (Stripe or Vipps) is a new adapter plus config. See `DOCS/PAYMENTS.md`.

## Authentication Architecture
- JWT strategy returns plain objects to prevent circular serialization issues.
- Roles are `customer`, `employee`, `admin`. The admin panel allows only staff; booking routes are staff-only on the server.
- Session expiry is handled in the axios response interceptor (`frontend/src/lib/api.ts`), not middleware.

## Database Architecture
- Migrations are listed explicitly in `backend/typeorm.config.ts`: a non-reversible `Baseline` (skips databases that already have the schema) followed by `CreatePayments`.
- Demo data (including the shop code) comes from the seeds, which are safe to re-run.
- TLS is on by default; `DATABASE_SSL=false` for local or Docker Postgres.

## Frontend Architecture
- One Vue 3 app with three areas: customer (`/`), TV display (`/tv-display`), admin (`/admin/*`, lazy-loaded).
- Shared HTTP client, errors and env in `frontend/src/lib`; feature code in `src/features/{customer,admin}`.

## Testing Architecture
- Backend Jest uses `rootDir: 'src'`; e2e tests in `backend/test` run against real PostgreSQL.
- Coverage is enforced at 100% for every metric in both projects.

## Deployment
- `docker-compose.yml` runs PostgreSQL, the API (applies migrations on start) and the frontend behind nginx, which proxies `/api`.
- The global `/api` prefix applies to every route.
