# Backend

NestJS 12 API with TypeORM 1 and PostgreSQL. All routes live under `/api`;
Swagger UI is at `/api-docs`.

```bash
cp .env.example .env   # DATABASE_URL, DATABASE_SSL=false for local Postgres, JWT_SECRET, MFA_ENCRYPTION_KEY, ...
pnpm install
pnpm migration:run     # migrations are listed in typeorm.config.ts
pnpm seed              # admin → initial data → bookings → orders
pnpm start:dev         # http://localhost:3000

pnpm lint:strict
pnpm test              # Jest, 100% coverage enforced
pnpm build
```

Payments: see [DOCS/PAYMENTS.md](../DOCS/PAYMENTS.md). Full setup: the [root README](../README.md).
