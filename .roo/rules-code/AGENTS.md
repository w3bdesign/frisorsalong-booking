# Project Coding Rules (Non-Obvious Only)

See the root `AGENTS.md` for the full guide.

## Database Seeding
- `pnpm seed` from `backend/` (entry `src/database/seeds/seed.ts`, logic in `run-seeds.ts`): admin → shop code → services and employee → sample bookings → sample orders. Seeds are idempotent.

## Authentication Patterns
- The JWT strategy returns plain objects, not entities, to prevent serialization issues.
- `ShopCodeGuard` requires the `x-shop-code` header and adds `shop` to the request (`RequestWithShop`). It counts each call against a daily limit, so never use it on polled endpoints.
- Admin token is stored as `admin_token` in localStorage. Admin access is an allowlist of `admin` and `employee`.
- Self-registration always creates a `customer`.

## Payments
- Never accept an amount or paid flag from the client; the amount comes from the service price.
- Status changes are compare-and-set updates in a transaction; do not switch to read-then-`save()`.

## Error Handling
- Norwegian user-facing messages. Use `extractErrorMessage(error, fallback)` from `frontend/src/lib/errors.ts` in stores; the admin login store has its own status-code mapping.
- A 401 on an admin page logs out and redirects to `/admin/login`.

## Testing Constraints
- Backend Jest `rootDir` is `src`; specs are `.spec.ts` next to the source. Run Jest via `node --experimental-vm-modules` (NestJS 12 is ESM-only).
- Frontend specs live in `__tests__/` and mock HTTP at `@/lib/api`.
- Keep coverage at 100%; no coverage-ignore comments.

## TypeORM Specifics
- Add every new migration to the explicit list in `typeorm.config.ts`.
- TypeORM 1 uses the object form for `relations` and `select`.
