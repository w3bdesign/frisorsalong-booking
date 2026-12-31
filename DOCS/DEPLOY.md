# Deploying for one salon

One small Linux server (a VPS with 2 GB RAM is plenty) runs everything with
Docker Compose. Caddy gets an HTTPS certificate for the salon's domain
automatically; only ports 80 and 443 are open.

```
Internet ──443──▶ Caddy ──▶ nginx (frontend) ──/api──▶ NestJS API ──▶ PostgreSQL
                                                         backup ──▶ ./backups
```

## 1. Server and domain

1. Rent a VPS (for example Hetzner, DigitalOcean or a Norwegian host) with Ubuntu, and install Docker with the Compose plugin.
2. Point the salon's domain (for example `kø.salongnavn.no` or `salongnavn.no`) at the server with an `A` record (and `AAAA` for IPv6).
3. Allow only SSH, HTTP and HTTPS in the firewall, e.g. `ufw allow OpenSSH && ufw allow 80,443/tcp && ufw allow 443/udp && ufw enable`.

## 2. Configuration

```bash
git clone https://github.com/w3bdesign/frisorsalong-booking.git && cd frisorsalong-booking
cp .env.example .env
```

Fill in `.env`. Generate every secret, never reuse one:

| Setting | Value |
|---|---|
| `DOMAIN` | the domain from step 1, without `https://` |
| `POSTGRES_PASSWORD`, `FAKE_PAYMENT_WEBHOOK_SECRET` | `openssl rand -base64 32` |
| `JWT_SECRET` | `openssl rand -base64 48` (at least 32 characters; the API refuses to start otherwise) |
| `MFA_ENCRYPTION_KEY` | `openssl rand -base64 32`; keep a copy with your other secrets, or everyone must set up two-step login again after a restore |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the salon owner's login (at least 15 characters) |
| `EMPLOYEE_*` | the first employee (more can be added in the admin panel) |
| `PAYMENT_MODE` | `in_salon` (customers pay at the counter) |

The shop code the customer pages send is built into the frontend image
(`VITE_SHOP_CODE`, default `SHOP123`) and seeded from `SHOP_CODE`; keep them the same.

Privacy: every night at 03:30 the API anonymises walk-ins older than 30 days
(name "Anonym", phone number, booking notes and cancellation reasons removed;
bookings and orders stay for the accounts). The customer page `/personvern` tells customers this. The salon is
the data controller and you process the data for it, so sign a data
processing agreement (databehandleravtale) with the owner before launch.
`DOCS/PERSONVERN.md` (in Norwegian) has the checklist, the processing record and
the routines for access, deletion and breaches.

## 3. Start

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml up -d --build
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml run --rm backend pnpm seed
```

Migrations run automatically when the API starts. The seed creates the admin,
the shop code, the services and the first employee; it is safe to run again.
In production it adds no sample bookings or orders.

Then open `https://<DOMAIN>/admin`, log in, scan the QR code with an authenticator app
(admins must use two-step login), save the recovery codes, and:

- set the opening hours, closed days and **Kontakt for personvern** (shown on the privacy page) under **Innstillinger**,
- add the employees under **Ansatte** (each gets a temporary password),
- check the prices and durations of the services (see "Changing services" below).

The TV in the salon opens `https://<DOMAIN>/tv-display` in full screen.

## 4. Check it

```bash
curl -I https://<DOMAIN>                 # 200, with Strict-Transport-Security and Content-Security-Policy
curl -o /dev/null -w '%{http_code}\n' https://<DOMAIN>/api-docs   # 404: the API description is off in production
curl -s https://<DOMAIN>/api/health/ready                      # {"status":"ok",...}
```

From another machine, `http://<server-ip>:3000` must not answer: the API is only reachable through Caddy.

## 5. Backups

The `backup` service dumps the database when it starts and every 24 hours to
`./backups/frisor-<date>.sql.gz`, keeping 14 days. **Copy that folder off the
server** as well, with a nightly cron job. `deploy/offsite-backup.sh` copies the
new files and deletes off-site copies older than 15 days, so names do not outlive
the clean-up. If there is no fresh backup it deletes nothing and exits with an
error. Choose storage in the EEA, and turn off versioning and object lock in the
bucket, or deleted copies stay there:

```bash
# crontab -e on the server (rclone configured for any S3-compatible storage)
30 4 * * * /root/frisorsalong-booking/deploy/offsite-backup.sh remote:frisor-backups
```

Restore into an empty database (test this once after the first backup):

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml stop backend
gunzip -c backups/frisor-YYYY-MM-DD_HHMM.sql.gz | \
  docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml exec -T db psql -U frisor -d frisor
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml start backend
```

## 6. Updating

```bash
git pull
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml up -d --build
docker image prune -f
```

## Changing services

There is no admin page for services yet. Change a price or duration in the database:

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml exec db \
  psql -U frisor -d frisor -c "UPDATE services SET price = 349, duration = 25 WHERE name = 'Standardklipp';"
```

Set `\"isActive\" = false` instead of deleting a service that has bookings.

## Lost phone

A recovery code works in place of the app code. Without one, check that the
person is who they say they are, then turn their two-step login off:

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml run --rm backend pnpm admin:reset-mfa owner@example.no
```

They are logged out everywhere, and an admin must scan a new QR code at the next login.

## Audit log

The table `audit_events` records sign-ins (also failed ones), password and
two-step login changes, and staff changes to employees, bookings, orders and
the salon settings. It holds ids, never names, emails or the changed values.
Admins read it, newest first, at `GET /api/audit-events?page=1&pageSize=50`;
there is no page for it in the admin panel yet. On the server:

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml exec db sh -c \
  'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT * FROM audit_events ORDER BY occurred_at DESC LIMIT 50"'
```

Events are kept for 365 days and deleted every night at 03:45. A database
trigger refuses to change them, or delete them sooner. That stops the app, not
someone who owns the database, so the nightly backups are the second copy.

Privacy: sign-in events include the IP address, which is personal data. Tell
staff that it is stored for a year.

## Logs

`docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml logs -f backend`.
The API never logs tokens, passwords or customer details, and nginx keeps no
access log. Error logs can hold IP addresses; Docker keeps at most 3 × 10 MB per
service and then overwrites the oldest.
