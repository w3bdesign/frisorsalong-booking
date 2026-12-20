# Roadmap

Already in place:
- Walk-in booking with online payment through a provider seam (fake provider). Bookings are confirmed only when the payment is captured.
- A waiting-queue TV display.
- Admin panel for bookings, orders and employees, with role-based access (customer / employee / admin). Admin pages are staff-only on both client and server.
- Availability checks for scheduled bookings: working hours, and no overlap with the employee's other bookings.
- bcrypt password hashing, class-validator input validation, Swagger docs.
- Accessibility: 0 axe-core violations on all pages and modals, with layouts for phone, iPad and desktop.
- 100% test coverage (backend and frontend), end-to-end tests against PostgreSQL, CI, and a Docker Compose stack.

## Booking

- Make double-booking prevention race-safe. Today two simultaneous requests can both pass the availability check; a database exclusion constraint or a transaction with locking would close that.
- Let customers view, change or cancel their own bookings. This needs ownership checks first; booking routes are staff-only today.

## Staff

- Employee schedule view, and availability / blocked-time settings in the UI (availability exists in the data model only).
- Service management in the admin panel: add or edit services, prices and durations.
- Reports with export: bookings, revenue and per-employee performance.

## Payments

- A real provider: Stripe or Vipps, behind the existing `PaymentProvider` interface (see `DOCS/PAYMENTS.md`).
- Idempotency keys on `POST /api/payments`.
- Expiry of abandoned `awaiting_payment` bookings.
- Create the walk-in booking and its payment in one transaction. Today a failed payment insert leaves the booking and its temporary customer behind.
- Look up webhooks by our `paymentId` as well as the provider reference.
- Refunds in the admin panel.

## Security

- JWT refresh tokens.
- Rate limiting on auth and public endpoints (today only the shop's daily booking limit exists).
- Audit log of admin actions.

## Accessibility and design

- Trap Tab focus inside admin modals; they are `aria-modal` and close on Escape, but Tab can leave them.
- Return focus to the "Tilbakestill passord" button after the password modal closes. The employees table re-renders while loading, so the button is gone.
- Run Impeccable's full design pass (`/impeccable init`, then critique and polish) and record the design system in `DESIGN.md`.

## Operations

- A readiness check that includes the database (e.g. `@nestjs/terminus`). `/api/health` only reports that the process is up.
- Error tracking (e.g. Sentry).
- Automated deployment from CI.
- Redis caching for frequent reads. `REDIS_*` and `CACHE_TTL` in `backend/.env.example` are unused placeholders until then.
