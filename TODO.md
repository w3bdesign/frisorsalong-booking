# Roadmap

Already in place:
- Walk-in booking with online payment through a provider seam (fake provider). Bookings are confirmed only when the payment is captured.
- A waiting-queue TV display.
- Admin panel for bookings, orders and employees, with role-based access (customer / employee / admin). Admin pages are staff-only on both client and server.
- Availability checks for scheduled bookings: working hours, and no overlap with the employee's other bookings.
- bcrypt password hashing, class-validator input validation, Swagger docs.
- Race-safe scheduling (per-employee advisory lock), idempotent payment start (`Idempotency-Key`), and walk-in booking + payment created in one transaction.
- Rate limiting per IP (stricter on login, registration and payment start) and a database readiness check at `/api/health/ready`.
- Admin modals trap Tab focus and return it to the control that opened them.
- Accessibility: 0 axe-core violations on all pages and modals, with layouts for phone, iPad and desktop.
- 100% test coverage (backend and frontend), end-to-end tests against PostgreSQL, CI, and a Docker Compose stack.

## Booking

- Ignore cancelled bookings in the availability check (today they still block the slot).
- Let customers view, change or cancel their own bookings. This needs ownership checks first; booking routes are staff-only today.

## Staff

- Employee schedule view, and availability / blocked-time settings in the UI (availability exists in the data model only).
- Service management in the admin panel: add or edit services, prices and durations.
- Reports with export: bookings, revenue and per-employee performance.

## Payments

- A real provider: Stripe or Vipps, behind the existing `PaymentProvider` interface (see `DOCS/PAYMENTS.md`).
- Expiry of abandoned `awaiting_payment` bookings.
- Refunds in the admin panel.

## Security

- JWT refresh tokens.
- Audit log of admin actions.

## Accessibility and design

- Run Impeccable's full design pass (`/impeccable init`, then critique and polish) and record the design system in `DESIGN.md`.

## Operations

- Error tracking (e.g. Sentry).
- Automated deployment from CI.
- A shared rate-limit store (e.g. Redis) when running more than one API instance.
- Redis caching for frequent reads. `REDIS_*` and `CACHE_TTL` in `backend/.env.example` are unused placeholders until then.
