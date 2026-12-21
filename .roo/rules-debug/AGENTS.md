# Project Debug Rules (Non-Obvious Only)

See the root `AGENTS.md` for the full guide.

## Debugging Environment
- The JWT strategy (`backend/src/auth/strategies/jwt.strategy.ts`) logs headers and payloads to the console by design.
- TypeORM query logging is on when `NODE_ENV=development`.
- Swagger at `/api-docs` keeps authorization between reloads, which is useful for testing staff endpoints.

## Commands
- `pnpm seed` (backend) fills an empty database and is safe to re-run; it does not reset data.
- `pnpm test:debug` runs Jest with `--inspect-brk`; `pnpm start:debug` runs NestJS in debug and watch mode.
- `pnpm test:e2e` drops and rebuilds its own database (`E2E_DATABASE_URL`) every run.

## Database Debugging
- Connection errors against local Postgres are often TLS: set `DATABASE_SSL=false`.
- Migrations are listed explicitly in `typeorm.config.ts`.
- A booking stuck in `awaiting_payment` means its payment never settled; check the `payments` row and the logs for "review manually".

## Frontend Debugging
- A 401 on an admin page clears `admin_token` and redirects to `/admin/login` (`frontend/src/lib/api.ts`).
- Norwegian fallback messages can hide the underlying API error; the backend's `message` is shown when it has one.
- The fake payment provider declines phone numbers ending in `00000000`.

## Testing Debug
- Backend Jest runs from `src` (`rootDir`); coverage goes to `backend/coverage`.
- Coverage thresholds are 100%; a failing run may be a threshold, not a test.
