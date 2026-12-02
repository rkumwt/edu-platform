# RPSC Technical Exam Prep Platform

Exam-preparation platform for Rajasthan technical government exams (RPSC Programmer, RPSC ACP, DoIT Informatics Assistant, and more later).

## Layout

```
apps/
  web/     Next.js public site, auth pages, user dashboard  → http://localhost:3000
  admin/   Next.js admin panel (noindex)                    → http://localhost:3001
  api/     NestJS API (/api/v1)                             → http://localhost:4000/api/v1/health
packages/
  ui/      shared shadcn/ui components + Tailwind v4 theme (consumed as TS source)
  types/   shared Zod schemas, enums, permission keys (compiled to dist/)
  config/  shared tsconfig, ESLint (flat config) and Prettier
```

### API source layout (`apps/api/src`)

```
main.ts, app.module.ts, app.setup.ts   bootstrap, module graph, global middleware
cli.ts, cli/                           maintenance commands (seed, admin:invite-super, …)
config/   env validation (Zod) + typed AppConfigService
common/   shared decorators, filters, pagination helpers
prisma/   PrismaService + soft-delete extension      generated/  Prisma client (generated)
redis/    Redis client + BullMQ queues               mail/       mail queue + templates
storage/  local-disk / S3 storage adapter            seed/       idempotent seeders
modules/  one folder per feature: admin, auth, contact, content, exams, health,
          leaderboards, notifications, payments, qr-login, rewards, subscriptions, users
```

Shared infrastructure stays at the top level; anything a user or admin can call lives in `modules/`.

## Prerequisites

- Node.js **24** (`nvm use` reads `.nvmrc`). NestJS 12 tooling needs Node ≥ 22.22 / 24.15.
- pnpm 9 (`corepack enable` picks the version pinned in `package.json`)
- Docker Desktop

## First-time setup

```bash
nvm use
corepack enable
pnpm install
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/admin/.env.example apps/admin/.env.local
docker compose up -d
pnpm --filter @repo/api db:deploy   # apply database migrations
pnpm --filter @repo/api db:seed     # exams, roles, demo content (dev only)
pnpm dev
```

- API: http://localhost:4000/api/v1/health · Swagger (dev only): http://localhost:4000/api/docs
- Web: http://localhost:3000 · Admin: http://localhost:3001 · Mailpit: http://localhost:8025

## Dev infrastructure (`docker compose up -d`)

| Service  | URL / port                                       |
| -------- | ------------------------------------------------ |
| Postgres | `localhost:5432` (user/pass/db from root `.env`) |
| Redis    | `localhost:6379`                                 |
| Mailpit  | UI http://localhost:8025, SMTP `localhost:1025`  |

## File storage

There is no storage container. The API uses a storage adapter (`apps/api/src/storage/`):

- `STORAGE_DRIVER=local` (default): files are written to `apps/api/storage/` (gitignored). Private files are served through signed, expiring links: `/api/v1/files/<key>?exp=…&sig=…`.
- `STORAGE_DRIVER=s3`: AWS S3, or any S3-compatible server (set `S3_ENDPOINT`). Browsers get S3 presigned URLs.

Feature code only injects the interface, so switching drivers is a config change:

```ts
constructor(@Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter) {}

await this.storage.put("avatars/u1/x.webp", buffer, { contentType: "image/webp" });
const url = await this.storage.getSignedUrl("avatars/u1/x.webp");
```

Moving existing files from disk to S3 later: `aws s3 sync apps/api/storage s3://<bucket> --exclude "*.meta.json"` (the keys stay the same).

## Scripts (run from the repo root)

| Command                            | What it does                           |
| ---------------------------------- | -------------------------------------- |
| `pnpm dev`                         | Start web, admin and api in watch mode |
| `pnpm build`                       | Build everything (Turbo, cached)       |
| `pnpm lint`                        | ESLint in every package                |
| `pnpm typecheck`                   | `tsc --noEmit` in every package        |
| `pnpm test`                        | Unit tests (Vitest)                    |
| `pnpm --filter @repo/api test:e2e` | API e2e tests                          |
| `pnpm format`                      | Prettier                               |

### API database and maintenance (run from the repo root, or drop `--filter @repo/api` inside `apps/api`)

| Command                                                   | What it does                                                         |
| --------------------------------------------------------- | -------------------------------------------------------------------- |
| `pnpm --filter @repo/api db:migrate --name <name>`        | Create **and apply** a migration from schema changes (dev only)      |
| `pnpm --filter @repo/api db:migrate:create --name <name>` | Create a migration without applying it (review it, or hand-edit SQL) |
| `pnpm --filter @repo/api db:deploy`                       | Apply pending migrations (what production runs)                      |
| `pnpm --filter @repo/api db:status`                       | Show which migrations are applied                                    |
| `pnpm --filter @repo/api db:generate`                     | Regenerate the Prisma client                                         |
| `pnpm --filter @repo/api db:studio`                       | Open Prisma Studio                                                   |
| `pnpm --filter @repo/api db:seed`                         | Run seeders                                                          |
| `pnpm --filter @repo/api cli mail:test you@example.com`   | Send a test email through the queue (lands in Mailpit)               |
| `pnpm --filter @repo/api cli storage:test`                | Store a test file and print its signed URL                           |
| `pnpm --filter @repo/api cli leaderboards:recompute`      | Rebuild leaderboards and student stats now                           |
| `pnpm --filter @repo/api cli push:vapid`                  | Print a new Web Push (VAPID) key pair for `apps/api/.env`            |

**Migration rules:** one migration per schema change; always review the SQL; never edit an applied migration (add a new one); never use `prisma db push`. The schema is split by domain in `apps/api/prisma/schema/*.prisma`.

Web tests: `pnpm --filter @repo/web test` (unit) and `pnpm --filter @repo/web test:e2e` (Playwright in your installed Google Chrome; starts the API and web dev servers if they aren't running).

API e2e tests (`test:e2e`) need `docker compose up -d`. They use a separate `edu_test` database (created and migrated automatically) and Redis DB 1, so they never touch dev data.

## Public site and SEO

Business details shown in the footer, contact page, policies and structured data come from `apps/web/.env` (`NEXT_PUBLIC_BUSINESS_NAME`, `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_BUSINESS_ADDRESS`, `NEXT_PUBLIC_REFUND_DAYS`); fill them in before connecting real payments. Contact form messages go to `CONTACT_EMAIL` (API env; Mailpit in dev). Exam page summaries, patterns and FAQs are edited in admin under **Content → Exam pages**.

`/sitemap.xml` lists every public page in both languages. `/robots.txt` blocks all crawling unless `NEXT_PUBLIC_SITE_URL` starts with `https://`, so staging and local builds stay out of search engines.

## Admin panel

Bootstrap the first Super Admin (prints and emails a 48-hour invite link):

```bash
pnpm --filter @repo/api db:seed
pnpm --filter @repo/api cli admin:invite-super you@example.com
```

Open the link at http://localhost:3001, set a password, scan the QR code with an authenticator app (Google Authenticator, 1Password, …) and enter the code. Then invite other admins from **Admins**. Every admin sign-in is password + 6-digit code. `TWO_FACTOR_ENCRYPTION_KEY` in `apps/api/.env` encrypts 2FA secrets; back it up.

Admin e2e: `pnpm --filter @repo/admin test:e2e`.

## Payments

`PAYMENT_GATEWAY=mock` (the default) uses a built-in fake gateway: checkout opens a small dialog where you pick **Pay** or **Fail**, and a simulated webhook follows. Demo plans come from `db:seed`. The mock gateway refuses to start in production.

Razorpay test mode:

1. Razorpay Dashboard (Test mode) → Account & Settings → API Keys → generate a key pair.
2. Set `PAYMENT_GATEWAY=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` in `apps/api/.env`.
3. Webhooks → Add: URL `https://<public-host>/api/v1/payments/webhooks/razorpay`, a secret (put it in `RAZORPAY_WEBHOOK_SECRET`), events `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`. Razorpay can't reach `localhost`; use a tunnel such as `cloudflared tunnel --url http://localhost:4000` to test webhooks locally.
4. Use Razorpay's test cards / UPI ids on the checkout popup.

How an order completes: after checkout the browser sends the payment id and signature to `POST /orders/:id/verify`; the API checks the signature **and** fetches the payment from Razorpay before granting access. The webhook does the same independently, so access is granted even if the browser closes. Both paths are idempotent (row lock on the order + one row per webhook event id), so duplicates are harmless. Prices always come from the database, never from the browser.

Refunds are full refunds started by an admin with `refunds.create` from the order page; access is revoked when the gateway confirms.

## Referrals and points

Every student gets a share link `/r/CODE`. A friend who signs up through it gets a first-plan discount; the referrer earns points once that order is past the refund window. Admins create affiliate promo codes (discount only, no payouts) under **Rewards → Affiliates**, and tune rates under **Rewards → Referral & points settings**.

Background jobs (BullMQ, started with the API): points expiry nightly at 00:30 IST, referral payouts hourly, and returning points from unpaid orders every 30 minutes.

## Leaderboards and public profiles

Weekly, monthly and all-time boards per exam live at `/leaderboard/<exam-slug>`; each student has a page at `/u/<username>`. A background job rebuilds boards and stats every 15 minutes (and at API start). Students control what's shown under **Settings → Privacy**; admins can hide a profile from the user's page, manage reserved usernames, and trigger a rebuild under **Students → Leaderboards**.

## App install, push notifications and QR login

The student site is an installable PWA (Serwist): manifest, icons, offline page and an "Install the app" card on the dashboard. The service worker lives at `/serwist/sw.js`; it caches public pages and static files but never signed-in pages or API responses. It's off in `next dev` (set `NEXT_PUBLIC_ENABLE_SW=true` in `apps/web/.env` to try it); use a production build (`pnpm build`, then `next start`) to test install and offline.

**Push notifications** are self-hosted Web Push: the API encrypts each message and sends it straight to the browser's push service with your VAPID key. No third-party notification provider is involved.

1. Generate keys once: `pnpm --filter @repo/api cli push:vapid`, then paste them into `apps/api/.env` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`). Without keys, push is simply off.
2. Students turn notifications on per device under **Settings → Notifications** and choose categories (announcements, test reminders, plan expiry, points expiry). On iPhone/iPad this only works from the home-screen app (iOS 16.4+).
3. Admins send announcements to all students or one exam's students under **Engagement → Notifications** (`notifications.send` permission).
4. Reminders run hourly: a published test opening in the next 24 h (students targeting that exam), a plan ending within 3 days (unless already renewed), and points expiring within 7 days. Each reminder is sent once (`reminder_logs`).

**QR login:** on a computer, **Log in with QR code** shows a code that changes every 60 s. Scan it with a phone that's signed in (phone camera, or **Scan QR login** in the app menu), check the computer's browser, system and IP, and tap Approve. The computer gets its own session over a WebSocket (`/api/socket.io`); codes are single-use and rate-limited per IP.

## Google sign-in (optional)

1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → **Web application**.
2. Authorized redirect URI: `http://localhost:4000/api/v1/auth/google/callback` (add the production one later).
3. Put the client id, secret and that redirect URI in `apps/api/.env` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`).
4. Start sign-in by navigating the browser (not fetch) to `http://localhost:4000/api/v1/auth/google?redirect=/en/dashboard&ref=CODE`.

Without these, the Google routes return 503 and everything else works.

## Production (Docker + Cloudflare Tunnel)

The whole stack runs in Docker on one machine and is exposed only through a Cloudflare Tunnel. Step-by-step guide for the Mac mini: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Learning guide

`docs/learn/index.html` explains how the project was built, commit by commit, with a from-scratch setup guide and hands-on exercises. Regenerate it after new commits with `node scripts/learn-docs/build.mjs`.

```bash
cp .env.production.example .env.production   # fill in DOMAIN, TUNNEL_ID, secrets, SMTP, Razorpay
./scripts/prod.sh tunnel-config              # deploy/cloudflared/config.yml
./scripts/prod.sh up -d --build              # migrate runs before the API starts
./scripts/prod.sh invite-admin you@example.com
./scripts/prod.sh backup | verify-backup | restore
```

- Images: `apps/api/Dockerfile` (targets `runner` and `migrate`), `apps/web/Dockerfile`, `apps/admin/Dockerfile` (Next.js standalone). Build context is the repo root; `turbo prune` keeps each image to the packages it needs.
- `docker-compose.prod.yml`: postgres, redis, migrate (one-shot), api, web, admin, cloudflared, backup (nightly dump + uploads archive with an automatic test restore). No host ports.
- In production the API refuses non-https origins, a missing `COOKIE_DOMAIN`, insecure cookies and the mock payment gateway; demo seeders are skipped unless `SEED_DEMO=true`.

## Adding a shadcn/ui component

Run the shadcn CLI inside `packages/ui` so components land in the shared package:

```bash
cd packages/ui && pnpm dlx shadcn@latest add dialog
```

Then import it in an app: `import { Dialog } from "@repo/ui/components/dialog"`. Generated files may use `@/` style imports; change them to relative imports (`../lib/utils`), as in `button.tsx`.
