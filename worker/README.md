# WOS Guide Founding Alliance Pass Worker

Cloudflare Worker + KV backend for the €15 Founding Alliance Pass: Stripe Checkout, pass verification, cloud-saved Rally rosters, and server-side Discord call-ups.

This Worker uses only Web Standards and the Web Crypto API. It has no paid npm dependencies and is meant to run on the Cloudflare Workers free tier.

**Do not deploy from this pull request.** Setup below is for the site owner after merge.

## What it stores

| KV key | Contents |
| --- | --- |
| `pass:<sha256>` | Hashed pass metadata: tier, alliance, issuedAt |
| `session:<sessionId>` | Checkout session → Pass key with a 20-minute TTL. The first successful `GET /api/pass/from-session` claims the key; later reads return `410`. Missing records stay `404 pending` so the site can retry. |
| `roster:<id>` | Rally roster only (name, rally type, leaders, marches, members and their joiner heroes), pass hash, edit-token hash. Foundry and Canyon sign-ups, plans and attendance are not stored |
| `discord:<id>` | Discord webhook URL (never returned to the browser) |

Public `GET /api/rosters/:id` returns the roster, `updatedAt`, and `hasDiscordWebhook`. It never returns `editToken`, `passKeyHash`, or the Discord webhook URL.

## 1. Create the KV namespace

From this `worker/` directory, after installing [Wrangler](https://developers.cloudflare.com/workers/wrangler/):

```
npx wrangler login
npx wrangler kv namespace create WOS_KV
npx wrangler kv namespace create WOS_KV --preview
```

Copy the printed `id` values into `worker/wrangler.toml`:

```
[[kv_namespaces]]
binding = "WOS_KV"
id = "<production namespace id>"
preview_id = "<preview namespace id>"
```

## 2. Set secrets

Never put these values in git, `wrangler.toml`, or frontend code.

```
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
```

Optional:

```
npx wrangler secret put STRIPE_PRICE_ID
npx wrangler secret put STRIPE_PAYMENT_LINK_URL
```

- `STRIPE_PRICE_ID`: a one-time €15 EUR Price. If it is unset, Checkout uses inline `price_data` for 1500 EUR cents.
- `STRIPE_PAYMENT_LINK_URL`: used only as a fallback when a Checkout Session cannot be created. Must be an `https://buy.stripe.com/` or `https://stripe.com/` URL.

`STRIPE_SECRET_KEY` is used only on the Worker when calling `https://api.stripe.com/v1/checkout/sessions`. It is never returned in a response.

## 3. CORS allowlist

`ALLOWED_ORIGINS` in `wrangler.toml` is a comma-separated list. The default is:

```
https://wosguide.org
```

Add another origin only if you need it, for example a local preview:

```
ALLOWED_ORIGINS = "https://wosguide.org,http://127.0.0.1:4173"
```

Browser requests whose `Origin` is not on the list receive `403`. Stripe webhooks do not send a browser Origin and are authenticated with `Stripe-Signature` instead.

## 4. Stripe webhook endpoint

In the Stripe Dashboard, add an endpoint:

```
https://<your-worker>.workers.dev/api/stripe/webhook
```

or your custom Worker route.

Subscribe to:

- `checkout.session.completed`

Copy the endpoint signing secret (`whsec_...`) into:

```
npx wrangler secret put STRIPE_WEBHOOK_SECRET
```

The Worker verifies `Stripe-Signature` (`t=...,v1=...`) with HMAC-SHA256, rejects timestamps outside a 5-minute window, and issues a Pass only when `payment_status === "paid"`, `mode === "payment"`, `currency === "eur"`, and `amount_total` equals `PASS_AMOUNT_CENTS` (default `1500`). Replayed events for the same Checkout Session reuse the same Pass key. Mismatched paid sessions are acknowledged and ignored.

Checkout success and cancel URLs:

- Success: `https://wosguide.org/?pass_session={CHECKOUT_SESSION_ID}#rally`
- Cancel: `https://wosguide.org/#rally`

After payment, the site calls `GET /api/pass/from-session?session_id=...` to retrieve the Pass key.

## 5. Point the site at the Worker

In `index.html`, set the Worker origin (no trailing slash):

```html
<meta name="wos-api-base" content="https://<your-worker>.workers.dev">
```

Leave `content=""` until the Worker is deployed. With an empty API base the free site stays fully usable: WG1 codes, copy-paste roster export, and Foundry call-up copy keep working, and Pass / cloud / Discord actions stay quietly disabled.

## 6. Deploy (owner only, after review)

```
npx wrangler deploy
```

This repository change does not deploy the Worker.

## API summary

| Method | Path | Auth |
| --- | --- | --- |
| `POST` | `/api/checkout` | none |
| `POST` | `/api/stripe/webhook` | Stripe signature |
| `GET` | `/api/pass/from-session?session_id=` | Checkout session id |
| `POST` | `/api/pass/verify` | Pass key in JSON `{ key, alliance? }` |
| `POST` | `/api/rosters` | Pass key |
| `GET` | `/api/rosters/:id` | public read |
| `PUT` | `/api/rosters/:id` | Pass key + `X-Edit-Token` |
| `DELETE` | `/api/rosters/:id` | Pass key + `X-Edit-Token` |
| `PUT` | `/api/rosters/:id/discord` | Pass key + `X-Edit-Token` |
| `DELETE` | `/api/rosters/:id/discord` | Pass key + `X-Edit-Token` |
| `POST` | `/api/rosters/:id/discord/callup` | Pass key + `X-Edit-Token` |

Send the Pass key as `Authorization: Bearer WOS-PASS-...` or `X-Pass-Key`. JSON bodies must use `Content-Type: application/json`.

Discord webhook URLs must be exactly:

- `https://discord.com/api/webhooks/<id>/<token>`
- `https://discordapp.com/api/webhooks/<id>/<token>`

Any other host, scheme, or path is rejected.
