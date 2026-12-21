# Payments

Online payment for walk-in bookings goes through a provider-agnostic seam in
`backend/src/payments/`. Today the only provider is a **fake** one, for
development and demos. Stripe or Vipps can be added later without touching the
booking flow.

## Flow

```
Customer            Frontend                 Backend                       Provider
   │  Betal nå         │                        │                              │
   │──────────────────▶│ POST /api/payments     │                              │
   │                   │  (x-shop-code)         │ booking: awaiting_payment    │
   │                   │───────────────────────▶│ payment: pending             │
   │                   │                        │ createPayment() ────────────▶│
   │                   │                        │◀──── status / redirectUrl ───│
   │                   │◀── PaymentResponse ────│                              │
   │                   │                        │                              │
   │  (redirect providers only)                 │                              │
   │──── pays on provider page ───────────────────────────────────────────────▶│
   │◀─── back to /payment/return?paymentId= ───────────────────────────────────│
   │                   │ GET /api/payments/:id  │ getPayment() ───────────────▶│
   │                   │  (polls until settled) │                              │
   │                   │                        │◀── POST /api/payments/webhook/<provider>
```

- The **amount always comes from the service price** on the server. The client
  sends only `serviceId`, `firstName` and an optional `phoneNumber`; any extra
  field is rejected.
- A booking created this way starts as `awaiting_payment`, which the waiting
  queue ignores. It becomes `confirmed` when the payment is captured, and
  `cancelled` when it fails or is cancelled.
- Status updates are a compare-and-set on the current status, and only the
  transitions below are allowed. A repeated or late webhook, or a webhook racing
  a status poll, is therefore harmless.
- The payment and its booking are updated in one transaction, and the booking
  change is conditional too: a capture only confirms a booking that is still
  `awaiting_payment`. If staff cancelled it in the meantime, the booking is left
  alone and a warning is logged so the payment can be refunded by hand.
- Only a failure of the provider call marks a payment failed. A database error
  after the provider answered is returned as an error without cancelling a
  payment the provider may already have captured.
- Customers can only enter the queue through this flow. `POST /api/bookings/walk-in`
  (pay at the counter) is staff-only.

## Status model

| Payment status | Can move to | Booking status |
| --- | --- | --- |
| `pending` | `authorized`, `captured`, `failed`, `cancelled` | `awaiting_payment` |
| `authorized` | `captured`, `failed`, `cancelled` | unchanged |
| `captured` | `refunded` | `confirmed` (only from `awaiting_payment`) |
| `failed` | — | `cancelled` (only from `awaiting_payment`) |
| `cancelled` | — | `cancelled` (only from `awaiting_payment`) |
| `refunded` | — | `cancelled` (from `awaiting_payment`, `pending` or `confirmed`) |

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/payments` | `x-shop-code` | Start an online-paid walk-in booking |
| `GET` | `/api/payments/:id` | none (UUID) | Status for the return page; refreshes from the provider while in flight |
| `POST` | `/api/payments/webhook/:provider` | provider signature | Provider status updates |
| `GET` | `/api/payments/booking/:bookingId` | JWT, admin or employee | Latest payment for a booking (admin booking details) |

`GET /api/payments/:id` is public on purpose so the return page can poll it.
It does not use `ShopCodeGuard`, because that guard counts every call against
the shop's daily booking limit. The response carries no contact details.

## Configuration (`backend/.env`)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PAYMENT_PROVIDER` | `fake` | Provider to use. An unknown value stops the app at startup. |
| `PAYMENT_ALLOW_FAKE` | `false` | With `NODE_ENV=production` the fake provider is refused unless this is `true` (demo deployments). |
| `FAKE_PAYMENT_WEBHOOK_SECRET` | `fake-webhook-secret` outside production | HMAC secret for fake-provider webhooks. Required (and must not be empty) in production. |
| `PUBLIC_APP_URL` | `http://localhost:5173` | Frontend URL; redirect providers return customers to `<url>/payment/return`. |

## The fake provider

`backend/src/payments/providers/fake-payment.provider.ts`

- Captures immediately, with no redirect.
- **Declines any phone number ending in `00000000`** (for example `00000000` or
  `+47 000 00 000`), so the failure screen can be demoed.
- Webhooks are signed like a real provider's: HMAC-SHA256 of the raw body as
  exactly 64 hex characters in the `x-fake-signature` header. For example, to refund a payment:

  ```bash
  BODY='{"providerReference":"fake_…","status":"refunded"}'
  SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$FAKE_PAYMENT_WEBHOOK_SECRET" -hex | awk '{print $2}')
  curl -X POST localhost:3000/api/payments/webhook/fake \
    -H 'content-type: application/json' -H "x-fake-signature: $SIG" -d "$BODY"
  ```

## Adding Stripe or Vipps

1. Implement `PaymentProvider` (`backend/src/payments/payment-provider.interface.ts`)
   in `backend/src/payments/providers/<name>-payment.provider.ts`:
   - `createPayment`: create a Stripe Checkout Session or Vipps ePayment, using
     `toMinorUnits(amount)` (øre), our `paymentId` as metadata/reference, and
     `returnUrl`. Return the provider's id as `providerReference`, status
     `pending`, and its checkout URL as `redirectUrl`.
   - `getPayment`: fetch the session/payment and map its state to `PaymentStatus`.
   - `refund`: call the provider's refund API.
   - `parseWebhook`: verify the signature over the **raw body** (the app is
     created with `rawBody: true`) and map the event. Throw
     `UnauthorizedException` on a bad signature.
2. Add a `case` for it in `createPaymentProvider`
   (`backend/src/payments/payment-provider.factory.ts`), reading its keys from
   `ConfigService`, and add the name to `SUPPORTED_PAYMENT_PROVIDERS`.
3. Add its keys to `backend/.env.example`.
4. Point the provider's webhook at `https://<api-host>/api/payments/webhook/<name>`.
5. Mirror the fake provider's spec for the new adapter, with the HTTP client mocked.

The frontend needs no changes: it already follows `redirectUrl` and has the
`/payment/return` page.

## Known limitations

- No idempotency key yet: a retried `POST /api/payments` creates a second booking
  and payment. The frontend disables the button while a payment is in flight;
  a real provider integration should add an `Idempotency-Key` header and pass it on.
- `awaiting_payment` bookings from abandoned redirects are never expired. They
  stay out of the queue, but a cleanup job is needed once a redirect provider is live.
- The webhook looks payments up by provider reference only; a real adapter should
  also accept our `paymentId` from the provider's metadata, in case the webhook
  arrives before the reference is stored.


## Retries, idempotency and webhooks

- `POST /api/payments` takes an optional `Idempotency-Key` header (1-255 printable ASCII characters). A repeat with the same key returns the stored payment; the same key with different details answers 422. Concurrent requests with one key produce one payment: the losers' inserts roll back on the unique index.
- The walk-in booking, its temporary customer and the payment row are inserted in one transaction. The provider is called after the commit, so no transaction waits on the network.
- The frontend sends a new key per attempt and reuses it only when retrying after a network error or a 5xx.
- Webhooks are matched by provider reference, or by our `paymentId` when the provider echoes it (Stripe metadata, Vipps reference). This covers a webhook that arrives before the create call has returned.
- Payment start is rate limited to 20 requests per minute per IP; webhooks are not rate limited.
