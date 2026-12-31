# AGENTS.md

This file provides guidance to agents when working with code in this repository.

## Layout
- `backend/` - NestJS 12 API (CommonJS project, TypeORM 1, PostgreSQL, TypeScript 6). All routes are under `/api`; Swagger at `/api-docs` (off when `NODE_ENV=production` unless `SWAGGER_ENABLED=true`).
- `frontend/` - one Vue 3 app (strict TypeScript, Pinia, Tailwind CSS 4): customer pages at `/`, `/booking`, `/payment`, `/payment/return`, the TV queue at `/tv-display`, and the admin panel under `/admin/*` (lazy-loaded). Code lives in `src/features/{customer,admin}`; shared code in `src/lib`, `src/components/base` and `src/layouts`.
- `deploy/` - production override (`docker-compose.prod.yml`: Caddy with HTTPS and security headers, nightly `pg_dump` to `backups/`) and `Caddyfile`; `DOCS/DEPLOY.md` explains setup.
- `DOCS/` - architecture, conventions, `PAYMENTS.md` and `DEPLOY.md`. `screenshots/` - current screenshots used by the README.

## Agent Tooling
- Project skills live in `.claude/skills/`: NestJS (`nestjs*`, from `@nestjs/skills`), `agent-browser`, and `impeccable`.
- Use `agent-browser` for browser automation. Before the first use, run `agent-browser skills get core` and follow it. Use your own `--session` name. `agent-browser a11y` runs axe-core; keep every page at 0 violations.
- Use `impeccable` for UI design work; `npx impeccable detect frontend/src` runs its anti-pattern detector without an AI model.

## Critical Commands
- Backend (run from `backend/`):
  - `pnpm migration:run` - TypeORM migrations; the list is hardcoded in `typeorm.config.ts`, so add each new migration there.
  - `pnpm seed` - seeds in order: admin → shop code → services and employee → sample bookings → sample orders. Safe to re-run: existing data is reused and sample bookings/orders are only added to an empty database.
  - `pnpm lint:strict` - type-aware ESLint, zero warnings (CI).
  - `pnpm test` - Jest with coverage. Runs through `node --experimental-vm-modules` because NestJS 12 packages are ESM-only. For one file: `node --experimental-vm-modules node_modules/jest/bin/jest.js src/path/file.spec.ts`.
  - `pnpm test:e2e` - boots the real app against PostgreSQL (`E2E_DATABASE_URL` is required, e.g. `postgresql://frisor:<password>@localhost:5432/frisor_e2e`). It DROPS and rebuilds that database every run; never point it at real data.
- Frontend (run from `frontend/`): `pnpm type-check`, `pnpm lint:check`, `pnpm test:coverage`, `pnpm build-only`; `pnpm dev` proxies `/api` to `http://localhost:3000`.
- Full stack: `cp .env.example .env` and fill in the secrets (compose has no defaults for them), then `docker compose up --build` (app on http://localhost:8080, API on :3000) and `docker compose run --rm backend pnpm seed`.
- No credentials in code: Docker reads them from `.env`, CI's throwaway Postgres uses trust auth (no password), and the e2e tests generate their own. SonarCloud fails the quality gate on hard-coded passwords.

## Verify Before Pushing
CI, SonarCloud and Codacy only report after a push, so catch failures locally first. Run all of this, fix what fails, and only then call a change ready.
1. **CI, exactly as `.github/workflows/codecov.yml` runs it.** Backend (from `backend/`, needs Postgres): `pnpm install --frozen-lockfile && pnpm lint:strict && pnpm test && pnpm build`, then `E2E_DATABASE_URL=postgresql://frisor:<password>@localhost:5432/frisor_e2e DATABASE_SSL=false pnpm test:e2e`. CI has no `.env` file: a local `backend/.env` can hide a missing variable (the startup validation in `env.validation.ts` needs `DATABASE_URL`, `JWT_SECRET` and `MFA_ENCRYPTION_KEY`), so run the backend tests from a clean checkout without one (`git worktree add /tmp/ci <ref>`, `pnpm install --frozen-lockfile`) before calling a change ready. Run e2e three times after touching anything concurrent: intermittent e2e failures here have been real races. Frontend (from `frontend/`): `pnpm install --frozen-lockfile && pnpm type-check && pnpm lint:check && pnpm test:coverage && pnpm build-only`.
2. **UI changes:** check the page with `agent-browser` at 375, 768, 1024 and 1440 px: `agent-browser a11y` must report 0 violations, and the page must not scroll horizontally.
3. **SonarCloud** uses Automatic Analysis (no scanner step in CI, no `sonar-project.properties`), so it cannot run offline. Write markup it accepts:
   - Native elements instead of ARIA roles: `<dialog open aria-modal="true">` (add `relative` when the panel is centred by a flex parent), `<output>` for `role="status"`, and `<section aria-label>` for `role="region"`.
   - No `tabindex` on non-interactive elements. Avoid scroll containers that need one: use cards below `lg` and a table that fits from `lg` up (see `OrdersView`).
   - No `role` on `<canvas>`: wrap it in `<figure>` with an `sr-only` `<figcaption>`.
   - No keys that look like credentials (`PASSWORD`, `TOKEN`) with literal values in workflows or code.
   - Type lookup tables as `Partial<Record<string, T>>` (or use a `Map`) when a lookup can miss. Sonar reports `??` after a plain `Record<string, T>` lookup as an unnecessary conditional, and the local lint does not catch it.
   - To scan before upload, the owner must create a token (sonarcloud.io → My Account → Security) and switch the project off Automatic Analysis (Administration → Analysis Method), because SonarCloud refuses scanner runs while it is on. That also means CI then needs its own scanner step, so ask the owner before suggesting it.
4. **Codacy:** its ESLint runs without type information. The false-positive ESLint8 patterns (`no-unused-vars`, `xss_no-mixed-html`, `security_detect-object-injection` and six type-aware `@typescript-eslint` rules) are disabled in the Codacy repository settings; don't "fix" code for those. To run Codacy's tools locally with the repository's settings, the owner provides a token: preferably a repository token (repository → Settings → Integrations → Project API), which only covers this repository, or an account API token (Account → Access management):
   - `bash <(curl -Ls https://raw.githubusercontent.com/codacy/codacy-cli-v2/main/codacy-cli.sh)` to install the CLI.
   - `codacy-cli init --project-token "$CODACY_PROJECT_TOKEN" --provider gh --organization w3bdesign --repository frisorsalong-booking` (or `--api-token "$CODACY_API_TOKEN"`) to fetch the repository's tool settings, then `codacy-cli install` and `codacy-cli analyze` (`--tool eslint` or a path narrows it).
   - Keep the token and the generated `.codacy/` folder out of commits.
5. **After the push**, read results without tokens (the repository is public):
   - GitHub check runs: `https://api.github.com/repos/w3bdesign/frisorsalong-booking/commits/<sha>/check-runs`.
   - Sonar issues: `https://sonarcloud.io/api/issues/search?componentKeys=w3bdesign_frisorsalong-booking&pullRequest=<n>&resolved=false`.
   - Codacy's result appears as a check run. Its public API sometimes answers 404, so don't rely on it.
   - CI job logs need a GitHub login. Without one, reproduce the failing job locally with step 1.
6. **Push access:** with the GitHub CLI installed and the owner logged in once (`gh auth login`), an agent may commit and push to the PR branch (`dev`) when asked, but never to `main` and never merge. Don't commit `codacy.txt`, `PULL_REQUEST.md` or `.codacy/`.

## Non-Standard Patterns
- Never log tokens, request headers, passwords or personal data (names, emails, phone numbers); log ids and counts instead. Unexpected errors go through `UnexpectedErrorFilter` (`backend/src/config/unexpected-error.filter.ts`): logged on the server, answered with a Norwegian 500. Don't put `error.message` in an HTTP exception.
- `PAYMENT_MODE` decides how walk-ins pay (`backend/src/config/payment-mode.ts`): `in_salon` (default) – customers join the queue for free with `POST /api/queue` and pay at the counter; `online` – they pay first with `POST /api/payments`. `PaymentModeGuard` answers 404 on the other mode's route, and `GET /api/config` tells the frontend which mode is on.
- Public queue and payment requests send the `x-shop-code` header (validated by `ShopCodeGuard`; the code comes from the seeds via `SHOP_CODE`, not a migration). The guard only checks the code: the daily limit is charged by `ShopsService.consumeDailySlot` inside the walk-in's transaction, so only bookings that are really created count. Polled endpoints (`GET /api/queue/:id`, `GET /api/payments/:id`) are public by unguessable id and must not use the guard.
- Opening hours, closed dates and the last time to join live on the shop (`shops/opening-hours.ts`, admin page "Innstillinger" via `GET/PUT /api/shop/settings`). The app serves one salon: settings apply to the oldest active shop code. New walk-ins (queue and online payment) are refused with 409 outside opening hours (`ShopsService.assertAcceptsWalkIns`), after the idempotency replay so a retry still gets its ticket; staff can always add walk-ins. `GET /api/shop/status` tells the customer pages to show the closed notice. Weekday keys (`monday`…) are API keys only: show `WEEKDAY_LABELS` (`frontend/src/lib/weekdays.ts`).
- Waiting times come from one place: `BookingsService.queueSnapshot` + `estimateQueue` (`bookings/queue-estimate.ts`). The queue is one line per employee (each walk-in is assigned when it is created, to the working employee who is free first); the first in a line is in the chair, timed from the employee's last completion. `GET /api/bookings/upcoming/count` returns the waits, the staff working now (`employees/working-hours.ts`; no schedule = always working) and the wait for a new customer, and the front page, the booking form, the queue ticket and the TV all show those numbers. Don't compute waits in the frontend.
- Customers enter the queue only through `POST /api/queue` or `POST /api/payments`. `POST /api/bookings/walk-in` and the other booking routes are staff-only (admin/employee). There is no public registration: customers are only the temporary users created for walk-ins, and staff accounts are created by an admin.
- `BookingsService.update` applies only editable fields (startTime, status, notes, cancellationReason); `UpdateBookingDto` accepts but ignores the display fields the admin form sends.
- The admin panel allows only the "admin" and "employee" roles (allowlist `isStaff` in `frontend/src/features/admin/stores/auth.ts`, checked at login and when a stored session is restored). Backend roles are `customer`, `employee`, `admin`.
- Entities are returned from controllers, so private columns need `@Exclude()`: the global `ClassSerializerInterceptor` (`app.module.ts`) applies it. It only works on entity instances, not on plain copies (`{ ...user }`); auth responses use the explicit list in `toUserResponse`.
- Sessions end early in two ways, both checked in `JwtStrategy`: the JWT's `ver` must match `users.token_version` (raise it with `nextTokenVersion` whenever a password changes), and the employee record must be active. `PATCH /api/auth/password` returns a new token for the caller.
- Login has two steps when MFA is on: `POST /api/auth/login` answers `{ mfaRequired, challengeToken }`, and `POST /api/auth/mfa/verify` exchanges that plus a code for a session. The challenge is a JWT with a `purpose`, which `JwtStrategy` refuses as a session. All code checks go through `MfaService.check` (row lock: codes work once, five wrong codes lock for 15 minutes).
- `RolesGuard` answers 403 with `PASSWORD_CHANGE_REQUIRED` or `MFA_SETUP_REQUIRED` until a temporary password is replaced and, for admins, MFA is on (`auth/pending-setup.ts`; the frontend's `adminGuard` redirects to the matching page). Routes needed to finish the setup use only `JwtAuthGuard`.
- Audit log: every staff change calls `AuditService.record(entry, manager)` with the change's own transaction manager, so both are saved or neither. Services take the caller's id as their last argument (`actorId`). Add new actions to `AuditAction` (`audit/audit-event.entity.ts`). Store ids only, never names, emails or changed values; `ip` is for sign-in events. A trigger makes `audit_events` append-only for 365 days (`AUDIT_RETENTION_DAYS`; the migration has the same number), so tests cannot clean it up with `DELETE`.
- New passwords are 15-72 characters (`auth/dto/password-rules.ts`); login accepts any length so older passwords keep working. Lost phone: `docker compose run --rm backend pnpm admin:reset-mfa <email>` on the server (`exec` cannot start pnpm in this image).
- Booking create/reschedule take a Postgres advisory lock per employee (`bookings/employee-schedule-lock.ts`) and check availability in the same transaction. Walk-ins overlap by design, so there is no exclusion constraint.
- Rate limiting: a global `ThrottlerGuard` (300/min per IP) with tighter limits from `src/config/rate-limits.ts` on login and payment start; health and webhooks skip it. Set `TRUST_PROXY` (hop count) only behind a proxy (Docker sets 1 for nginx).
- `/api/health` is liveness; `/api/health/ready` pings the database (503 when it is down).
- `RequestWithShop` extends the Express Request with the `shop` property.
- `User` hashes passwords in `@BeforeInsert`/`@BeforeUpdate` but skips values that are already bcrypt hashes; seeds may pass either.
- The salon runs on Norwegian time whatever the server's time zone is. In the backend, "today", weekdays and times of day come from `backend/src/config/time.ts` (`startOfOsloDay`, `startOfNextOsloDay`, `osloWeekdayAndMinutes`), never `getHours`/`getDay`/`new Date(y, m, d)`. Timestamp columns are `timestamptz`. Frontend `Intl.DateTimeFormat` calls set `timeZone: 'Europe/Oslo'`.
- Walk-in customers are anonymised in place every night after `WALKIN_RETENTION_DAYS` (default 30; `users/walk-in-retention.service.ts`, `@nestjs/schedule`), matched by their `walkin_…@temp.com` email. Their bookings' notes and cancellation reasons are cleared too. The customer page `/personvern`, the notes hint in `BookingEditModal` and `DOCS/PERSONVERN.md` state the 30 days, so change them together. The access log is off in `frontend/nginx.conf` because it held customers' IP addresses.
- Postgres TLS is on by default (hosted databases); set `DATABASE_SSL=false` for local or Docker Postgres.
- Process entry points are one-liners: `backend/src/main.ts` → `bootstrap.ts`, `backend/src/database/seeds/seed.ts` → `run-seeds.ts`, `backend/src/database/scripts/reset-mfa.ts` → `run-reset-mfa.ts`. Put logic in the latter so it stays testable; only the entry files are excluded from coverage.

## Payments
- Online walk-in payments go through the `PaymentProvider` interface in `backend/src/payments/`; only the `fake` provider exists (phone numbers ending in `00000000` are declined). Read `DOCS/PAYMENTS.md` before touching payment code.
- The amount is always computed server-side from the service price. Never accept an amount or paid flag from the client.
- Payment status changes are compare-and-set updates in one transaction with a conditional booking update; keep them that way (no read-then-`save()`). A refund cancels the booking.
- `POST /api/payments` accepts an optional `Idempotency-Key` header (stored in a unique index); a repeat returns the stored payment, a reused key with different details answers 422. The frontend reuses the key only when retrying after a network or 5xx error.
- The walk-in booking, its temporary customer and the payment are inserted in one transaction; the provider is called after the commit. Webhooks match by provider reference, or by our `paymentId` when the provider echoes it.
- The baseline migration is deliberately not reversible.

## Error Handling
- Customers and staff are Norwegian: everything they can see is Norwegian (bokmål). That includes UI text, every HTTP error message from the backend, validation errors, data the app writes (such as the walk-in note "Drop-in fra …") and the seed data shown in the admin panel and screenshots. Only developer-facing text stays English: logs, `console.error`, config and seed failures, and internal errors that reach clients as a plain 500.
- Validation messages come from `backend/src/config/validation.ts`: `createValidationPipe()` (global pipe, also used by the e2e tests) rewrites class-validator errors as "<felt> <regel>". When you add a DTO field or a validator, add its label to `FIELD_LABELS` or its rule to `RULES`; don't add per-route `ValidationPipe`s. Use `parseUuid()` instead of `ParseUUIDPipe` for route ids.
- `extractErrorMessage` (`frontend/src/lib/errors.ts`) prefers the backend message and falls back to the caller's Norwegian text; the admin login store has its own status-code mapping.
- Backend JWT validation returns plain objects, not entities, to avoid serialization issues.
- A 401 on an admin page clears the session and redirects to `/admin/login` (`frontend/src/lib/api.ts`); 401s on public pages do not redirect.

## Frontend UI
- Tailwind CSS 4: there is no `tailwind.config.js`. Theme tokens (the `primary` scale, darkened for WCAG AA) and utilities such as `card`, `btn-primary`, `input` live in `frontend/src/assets/main.css`.
- Admin modals use the `useDialog` composable (`src/features/admin/composables/useDialog.ts`): `role="dialog"`, `aria-modal`, Tab is trapped inside, Escape closes, focus returns to the opener. Views must not unmount the opener while a modal is open (EmployeesView only swaps the table for loading/error before the first load).
- Layouts must work at 375 px, iPad (768 and 1024 px) and desktop with no page-level horizontal scroll; the staff bookings list switches from cards to a table at the `lg` breakpoint (`BookingActions` is shared by both).

## Testing Requirements
- Backend: Jest, `.spec.ts` next to the source file. Module path mapping: `src/(.*)` → `<rootDir>/$1`.
- Frontend: Vitest, specs in `__tests__/` next to the code; mock HTTP at `@/lib/api`.
- Coverage is 100% for statements, branches, functions and lines in both projects, enforced by `backend/jest.config.js`, `frontend/vitest.config.ts` and Codecov. Do not lower the thresholds or add coverage-ignore comments; remove unreachable code instead.

## Architecture Constraints
- TypeORM 1 uses the object form for `relations`/`select` (`{ booking: { service: true } }`), not string arrays.
- TypeScript is pinned to 6.0.x: typescript-eslint and ts-jest do not support TypeScript 7 yet.
- All API routes are prefixed with `/api` globally; the frontend calls same-origin `/api` (Vite proxy in dev, nginx in Docker).
- The admin session uses the localStorage key `admin_token` specifically (not a generic `token`).
- Swagger docs are available at `/api-docs` with persistent authorization (not in production).
- The environment is validated at startup (`backend/src/config/env.validation.ts`): add new required variables there. CORS allows only `PUBLIC_APP_URL`.
