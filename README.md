# Frisørsalong – Hair Salon Booking System

[![CI](https://github.com/w3bdesign/frisorsalong-booking/actions/workflows/codecov.yml/badge.svg)](https://github.com/w3bdesign/frisorsalong-booking/actions/workflows/codecov.yml)
[![Quality Gate Status][sonar-badge]][sonar-url]
[![Codacy Badge][codacy-badge]][codacy-url]
[![Backend coverage](https://codecov.io/gh/w3bdesign/frisorsalong-booking/graph/badge.svg?token=YDY1N2NMWA&flag=backend)](https://codecov.io/gh/w3bdesign/frisorsalong-booking)
[![Frontend coverage](https://codecov.io/gh/w3bdesign/frisorsalong-booking/graph/badge.svg?token=YDY1N2NMWA&flag=frontend)](https://codecov.io/gh/w3bdesign/frisorsalong-booking)

[sonar-badge]: https://sonarcloud.io/api/project_badges/measure?project=w3bdesign_frisorsalong-booking&metric=alert_status
[sonar-url]: https://sonarcloud.io/summary/new_code?id=w3bdesign_frisorsalong-booking
[codacy-badge]: https://app.codacy.com/project/badge/Grade/8a8b1bc2c732403caab609840e3bc6ec
[codacy-url]: https://app.codacy.com/gh/w3bdesign/frisorsalong-booking/dashboard?utm_source=gh&utm_medium=referral&utm_content=&utm_campaign=Badge_grade

A full-stack walk-in booking system for a Norwegian hair salon. Customers pick a
service, join the queue and pay online; a TV in the salon shows who is next; staff
manage bookings, orders and employees in an admin panel.

Built with **NestJS 12 + TypeORM + PostgreSQL** and **Vue 3 + Pinia + Tailwind CSS 4**.

![Service list](screenshots/desktop-1-services.png)

More screenshots (phone, iPad and desktop) are in [Screenshots](#screenshots) and the [`screenshots/`](screenshots) folder.

## What it does

**Customers** (`/`)
- Browse services with price and duration, and see the live waiting time.
- Book a walk-in slot and pay online. The salon gets a confirmed booking only once
  the payment is captured; a declined payment leaves nothing in the queue.

**Salon TV** (`/tv-display`)
- Full-screen queue showing who is waiting and for which stylist, refreshed every 30 seconds.

**Staff** (`/admin`)
- Dashboard with today's numbers and upcoming bookings.
- Bookings: view (including payment status), edit, cancel, complete into orders.
- Orders with a revenue chart.
- Employees (admin only): create, edit, deactivate, restore, reset passwords.
- Role-based access: admins see everything, employees see their own work, customers can't log in.

**API** (`/api`, Swagger at `/api-docs`)
- JWT auth for staff endpoints; public walk-in and payment endpoints are authorised
  per salon with an `x-shop-code` header and a daily booking limit.
- Payments behind a provider interface with a signed-webhook flow. A fake provider
  is built in; Stripe or Vipps can be added without touching the booking flow
  (see [DOCS/PAYMENTS.md](DOCS/PAYMENTS.md)).

## Privacy (GDPR)

- Walk-in customers' names, phone numbers and booking notes are deleted after 30 days.
- Customers can read how their data is used at `/personvern`.
- Staff changes are recorded in an append-only audit log, kept for one year, that stores ids instead of names.
- [DOCS/PERSONVERN.md](DOCS/PERSONVERN.md) (Norwegian) has the processing record,
  the routines for data requests and breaches, and what the salon must do before going live.

These features support GDPR compliance, but the salon is responsible for its own compliance.

## Screenshots

All screenshots are of the running app with seeded demo data, and every screen was
checked at phone (375–390 px), iPad (768 and 1024 px) and desktop widths with no
horizontal scrolling and zero axe-core accessibility violations.

### Customers – booking and paying on a phone

| Choose a service | Your details | Pay | Paid | Declined (test mode) |
| --- | --- | --- | --- | --- |
| ![](screenshots/mobile-1-select-service.png) | ![](screenshots/mobile-2-booking-form.png) | ![](screenshots/mobile-3-payment.png) | ![](screenshots/mobile-4-payment-success.png) | ![](screenshots/mobile-5-payment-declined.png) |

### Salon TV – the waiting queue

![TV display](screenshots/desktop-2-tv-display.png)

### Staff – admin panel

| Login | Dashboard |
| --- | --- |
| ![](screenshots/desktop-3-admin-login.png) | ![](screenshots/desktop-4-admin-dashboard.png) |
| **Bookings** | **Booking details with payment status** |
| ![](screenshots/desktop-5-admin-bookings.png) | ![](screenshots/desktop-6-admin-booking-details.png) |
| **Orders and revenue** | **Employees (admin only)** |
| ![](screenshots/desktop-7-admin-orders.png) | ![](screenshots/desktop-8-admin-employees.png) |

### Tablet and phone

| iPad – services | iPad – bookings (cards) | iPad landscape – bookings (table) | Phone – bookings |
| --- | --- | --- | --- |
| ![](screenshots/ipad-services.png) | ![](screenshots/ipad-admin-bookings.png) | ![](screenshots/ipad-landscape-admin-bookings.png) | ![](screenshots/mobile-admin-bookings.png) |

### API – Swagger

![API documentation](screenshots/desktop-9-api-docs.png)

## Quick start (Docker)

```bash
cp .env.example .env                         # then set the passwords and secrets in .env
docker compose up --build                    # Postgres, API and app
docker compose run --rm backend pnpm seed    # demo services, staff, bookings and orders
```

| | URL |
| --- | --- |
| App | http://localhost:8080 |
| Admin | http://localhost:8080/admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD` from your `.env`) |
| API docs | http://localhost:3000/api-docs |

The demo uses the fake payment provider: any phone number ending in `00000000` is declined.
The containers run as non-root users. Compose refuses to start until the secrets in `.env` are set.

## Local development

Requirements: Node.js 26, pnpm 12, PostgreSQL 18 (or `docker compose up db`).

```bash
# API on http://localhost:3000
cd backend
cp .env.example .env          # set DATABASE_URL; DATABASE_SSL=false for local Postgres
pnpm install
pnpm migration:run
pnpm seed
pnpm start:dev

# App on http://localhost:5173 (proxies /api to the backend)
cd frontend
pnpm install
pnpm dev
```

## Quality

| | Backend | Frontend |
| --- | --- | --- |
| Tests | Jest (`pnpm test`) | Vitest (`pnpm test:coverage`) |
| Coverage | 100% enforced | 100% enforced |
| Lint | `pnpm lint:strict` (type-aware, zero warnings) | `pnpm lint:check` |
| Types | `tsc` (via `pnpm build`) | `pnpm type-check` |

CI runs all of these on every push ([`.github/workflows/codecov.yml`](.github/workflows/codecov.yml)).

## Project structure

```text
backend/                NestJS API
  src/auth/             JWT login, roles, guards
  src/bookings/         bookings, walk-ins, waiting queue
  src/payments/         payment provider seam, fake provider, webhooks
  src/employees/ orders/ services/ shops/ users/
  src/database/         migrations and seeds
frontend/               Vue 3 app
  src/features/customer/   service list, booking, payment, TV display
  src/features/admin/      dashboard, bookings, orders, employees
  src/lib/                 API client, error handling, env
  src/router/              routes and the admin guard
DOCS/                   architecture, conventions, payments, deployment, privacy
docker-compose.yml      full local stack
```

## Documentation

- [DOCS/PAYMENTS.md](DOCS/PAYMENTS.md) – payment flow, status model, adding Stripe or Vipps
- [DOCS/PERSONVERN.md](DOCS/PERSONVERN.md) – privacy and GDPR routines (Norwegian)
- [DOCS/DEPLOY.md](DOCS/DEPLOY.md) – production setup, HTTPS and backups
- [DOCS/ARCHITECTURE.md](DOCS/ARCHITECTURE.md) – original system design
- [DOCS/CONVENTIONS.md](DOCS/CONVENTIONS.md) – code conventions
- [AGENTS.md](AGENTS.md) – notes for AI coding assistants
- [TODO.md](TODO.md) – roadmap

## License

GNU Affero General Public License v3.0 (AGPL-3.0) – see [LICENSE](LICENSE).
