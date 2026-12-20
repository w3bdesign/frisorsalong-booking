# Project Documentation Rules (Non-Obvious Only)

See the root `AGENTS.md` for the full guide and `DOCS/PAYMENTS.md` for payments.

## Architecture Context
- `backend/` (NestJS 12, TypeORM 1, PostgreSQL) and one `frontend/` Vue 3 app (customer pages, TV display, admin panel under `/admin`).
- All API routes are prefixed with `/api`; Swagger is at `/api-docs`.
- Shop scoping via the `x-shop-code` header, not the URL.

## Authentication Flow
- Roles: `customer`, `employee`, `admin`. The admin panel allows only `admin` and `employee`.
- JWT validation returns plain objects to avoid serialization issues.
- The admin session is stored in localStorage under `admin_token`.

## Database Patterns
- Seed order: admin → shop code → services and employee → sample bookings → sample orders; re-running is safe.
- Migrations are listed explicitly in `typeorm.config.ts` (not auto-discovered).

## Error Messages
- User-facing messages are Norwegian; `frontend/src/lib/errors.ts` prefers backend messages with a Norwegian fallback.
- The JWT strategy logs extensively by design.

## Testing
- Backend: Jest, `.spec.ts` next to the source; e2e against PostgreSQL in `backend/test`.
- Frontend: Vitest, `__tests__/` folders.
- Coverage is 100% for every metric in both projects.

## Development Environment
- `pnpm dev` in `frontend/` proxies `/api` to the backend on port 3000.
- Set `DATABASE_SSL=false` for local Postgres.
