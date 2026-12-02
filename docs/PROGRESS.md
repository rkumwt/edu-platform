# Progress

## Next

All phases in PROMPT.md are built. Remaining before launch: deploy on the Mac mini following `docs/DEPLOYMENT.md`, have the legal pages reviewed, fill in real business details, switch Razorpay to live keys, and check push delivery on the live domain.

## Phase 14: Learning docs file views (done)

- Each phase page starts with a folder tree of every file it touched; the numbers next to a file link to the commits that changed it.
- Each commit's files can be shown as a folder tree (default) or a flat list.
- Each file has Diff (unchanged runs folded), Side by side (before/after with line numbers), Full file, Copy file and Copy previous version. Diffs use full context so both versions are rebuilt in the browser without storing them twice.

## Phase 13: Learning docs (done)

- `scripts/learn-docs/build.mjs` generates `docs/learn/` (static HTML, open `docs/learn/index.html`) from the git history: one page per phase (one page per merged feature branch), every commit with why/concepts notes, every file changed with a description taken from its code, and the full diff.
- `setup.html`: rebuilding the project from scratch (tools, env files, Docker services, migrations, seeders, dev servers, tests, production).
- `exercises.html`: 32 hands-on exercises with hints and solutions that pull the real code from the repo.
- Hand-written notes live in `scripts/learn-docs/content/` (`notes.mjs` keyed by short commit hash, `exercises.mjs`). Re-run `node scripts/learn-docs/build.mjs` after new commits; `docs/learn` is generated and ignored by Prettier.

## Phase 12: Modules folder (done)

- API feature modules moved into `apps/api/src/modules/` (admin, auth, contact, content, exams, health, leaderboards, notifications, payments, qr-login, rewards, subscriptions, users). Infrastructure (config, common, prisma, redis, mail, storage, seed, cli) stays at the top of `src`.

## Phase 11: Production deployment (done)

**Done**

- **Images** (build context = repo root, `turbo prune --docker` so each image only sees its own packages, pnpm store cache mount):
  - `apps/api/Dockerfile`: `runner` target = `pnpm deploy --prod` node_modules + compiled `dist`, runs as `node`, only `/app/storage` writable, healthcheck on `/api/v1/health`. `migrate` target = builder stage running `prisma migrate deploy && node dist/cli.js seed`.
  - `apps/web/Dockerfile`, `apps/admin/Dockerfile`: Next.js `output: "standalone"` (with `outputFileTracingRoot` at the monorepo root), `public` + `.next/static` copied in, `NEXT_PUBLIC_*` as build args, runs as `node`, healthcheck on `/robots.txt`.
  - `.dockerignore` keeps `.env*` files, build output, storage and git out of the context.
- **`docker-compose.prod.yml`** (project `edu-prod`): postgres 17, redis (AOF, `noeviction`), `migrate` (one-shot; the API waits for `service_completed_successfully`), api, web (SSR calls the API at `http://api:4000` inside Docker), admin, `cloudflared`, `backup`, and a `restore` tool under the `tools` profile. No host ports. `restart: unless-stopped`, healthchecks, json-file log rotation (5 × 10 MB per service). URLs, CORS origins, `COOKIE_DOMAIN=.DOMAIN`, `DATABASE_URL` and `TRUST_PROXY=uniquelocal` are derived from `DOMAIN` + `.env.production` so they can't drift.
- **Cloudflare Tunnel**: locally managed tunnel; `deploy/cloudflared/config.yml.template` routes `DOMAIN` → web, `admin.DOMAIN` → admin, `api.DOMAIN` → api, anything else 404. `./scripts/prod.sh tunnel-config` renders it; credentials JSON is git-ignored.
- **Backups**: `deploy/backup/backup.sh` (pg_dump custom format + uploads tar.gz into `./backups`, written as `.partial` then renamed), `scheduler.sh` (daily at `BACKUP_TIME_UTC`, default 02:30 IST), retention `BACKUP_RETENTION_DAYS` (14) applied only after a successful run. Every nightly dump is **test-restored** into a scratch database (`restore.sh --verify`: migrations table, table count, users, archive listing) and dropped. `restore.sh` replaces the live DB (drop/create/`pg_restore --single-transaction`) and uploads; `./scripts/prod.sh restore` asks for confirmation, stops the apps, restores, starts everything (migrate re-applies newer migrations).
- **`scripts/prod.sh`**: compose wrapper + `tunnel-config`, `invite-admin`, `backup`, `verify-backup`, `restore`.
- **Hardening**
  - API: Helmet (HSTS in production, CSP `default-src 'self'` with `frame-ancestors` limited to the web/admin origins so the PDF viewer can still embed file links, `nosniff`, same-site CORP, no `X-Powered-By`).
  - API env validation in production: `WEB_URL`, `ADMIN_URL`, `STORAGE_PUBLIC_BASE_URL` and every CORS origin must be https and not localhost; `COOKIE_DOMAIN` required; `COOKIE_SECURE=false` refused (mock gateway was already refused).
  - Web/admin: `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'; base-uri 'self'; object-src 'none'`, `nosniff`, referrer policy, permissions policy (camera only on web, for the QR scanner), HSTS in production, no `X-Powered-By`; admin adds `X-Robots-Tag: noindex`.
  - Demo seeders (`demo-content`, `demo-plans`) are skipped in production unless `SEED_DEMO=true`. Before, they were silently marked as done in production.
- **`docs/DEPLOYMENT.md`**: Mac mini setup (sleep/power/auto-login, Docker Desktop memory), tunnel creation and DNS routes, `.env.production`, first start, first Super Admin, Cloudflare/Razorpay/Google settings, updates and rollbacks, backups (off-machine copy), restore, moving machines, logs, security checklist, troubleshooting.

- **Fix found by the production run:** Docker passes `KEY=` lines as empty env vars, and Nest's `ConfigService` fell back to that raw `""` for optional keys that validation had dropped, so the Google strategy crashed the API when Google sign-in wasn't configured. `AppConfigService.get` now treats blank as unset everywhere (unit test with the real `ConfigModule`).

**Verified locally** (images built on Apple silicon, stack started with a throwaway `edu.test` env, ports published only for the check): migrate applied all 13 migrations and seeded; api/web/admin healthy; API headers (HSTS, CSP, CORP, nosniff), CORS allows `https://edu.test` and rejects other origins, Swagger off; web/admin headers; web SSR reaches the API over the Docker network; service worker served; signed-out redirects. Backup + automatic verify; then a real restore through `./scripts/prod.sh restore` brought back a deleted user and a deleted uploaded file (owner uid 1000) and restarted the stack healthy. `cloudflared tunnel ingress rule` confirmed the three hostnames and the 404 fallback. Image sizes: api 1.08 GB, web 479 MB, admin 453 MB (migrate 2.5 GB, never runs long).

**Tests:** types 41; API unit 172 (+ blank-env config); web unit 27; admin unit 9; API e2e 107; web Playwright 12; admin Playwright 7. lint/typecheck/format clean.

**Env:** root `.env.production.example` (`DOMAIN`, `TUNNEL_ID`, `POSTGRES_*`, `BACKUP_TIME_UTC`, `BACKUP_RETENTION_DAYS`, `BACKUP_VERIFY`, and the API/web settings); API `SEED_DEMO`.

**Known issues / notes**

- The real tunnel, DNS, TLS at Cloudflare's edge, real SMTP, Razorpay webhooks and push delivery can only be checked on the Mac mini with the real domain (checklist in `docs/DEPLOYMENT.md` §5).
- Pages that list exams/plans are pre-rendered during the image build (no API yet), so they're empty for the first few minutes after the first deploy, until the 5-minute revalidation.
- The API image carries the Prisma CLI (~150 MB) because `@prisma/client` pulls it in as a peer; harmless, could be trimmed later.
- `cloudflare/cloudflared:latest` is unpinned; pin a tag if you want fully repeatable deploys.
- Backups stay on the Mac mini (`./backups`); copying them off the machine (Time Machine or another disk/cloud you choose) is up to you, as described in the guide.
- One machine, one API container: QR login's in-memory socket map and the BullMQ workers assume that.

## Phase 10: PWA, push notifications and QR login (done)

**Done**

- **PWA** (`@serwist/turbopack`, Next 16 / Turbopack): `app/manifest.ts` (name, icons incl. maskable, shortcuts to Mock tests and Scan QR), PNG icons generated from the brand mark (`apps/web/scripts/generate-icons.mjs`), apple-touch icon and `appleWebApp` meta, service worker built by the route `app/serwist/[path]/route.ts` from `app/sw.ts`. Offline fallback pages `/en/offline` and `/hi/offline` are precached. **Privacy rules first:** signed-in pages (`/dashboard`, `/tests`, `/settings`, …) and every cross-origin request except images/fonts (i.e. the API) are network-only, so nothing personal is cached on a shared phone. Off in `next dev` unless `NEXT_PUBLIC_ENABLE_SW=true`. "Install the app" card on the dashboard (browser install prompt; Share → Add to Home Screen instructions on iOS; hidden for 30 days on "Not now").
- **Web Push** (migration `add_push_notifications`): `push_subscriptions` (one row per browser endpoint; deleted on 404/410 or after 5 consecutive failures), `notification_preferences` (4 categories, default on), `notification_broadcasts` (admin sends with delivery counters), `reminder_logs` (unique kind × reference × user). Delivery is self-hosted: `web-push` builds the RFC 8291-encrypted, VAPID-signed request and the API POSTs it to the browser vendor's push service. In production only the real push services (FCM, Mozilla, Apple, Windows) are accepted as endpoints (no SSRF). One `notifications` queue: per-user sends, broadcasts (batched fan-out), hourly reminders.
- API: `GET /public/push/status` (VAPID public key), `POST /me/push/subscriptions`, `POST /me/push/unsubscribe`, `POST /me/push/test`, `GET|PUT /me/notifications/preferences`; admin `GET /admin/notifications`, `GET /admin/notifications/reach`, `POST /admin/notifications` (audited; exam-scoped admins may only message their exams), `POST /admin/notifications/reminders/run`. CLI `push:vapid` prints a key pair. New permission `notifications.send` (Super Admin and Admin).
- **Reminders** (hourly at :05): test opening within 24 h → students targeting the exam; plan ending within 3 days unless a longer plan for the same exams exists; points lots expiring within 7 days (one message per user). Messages are in the student's preferred language with IST times and open the relevant page.
- **QR login**: Socket.IO gateway `/qr-login` (path `/api/socket.io`, same CORS origins and proxy trust as HTTP). Desktop gets a 256-bit id as a QR (60 s, auto-refresh, pauses after 5 unscanned codes); the phone opens `/qr/<id>` (signed-in only), sees the desktop's browser, OS, IP and time, and approves or denies. Approval is single-use (Redis `SET NX`), sends the desktop a 30-second one-time code over the socket, and the desktop swaps it at `POST /auth/qr/exchange` for **its own** new session (its own IP/UA; cookies set on that response). Limits: 40 codes per IP per 10 min, 60 per socket, 5 s minimum between refreshes, HTTP throttles on describe/approve/exchange. In-app scanner at `/scan` uses the browser's BarcodeDetector (Android Chrome); elsewhere the phone camera app opens the link.
- Web: Settings → Notifications (per-device on/off, categories, send a test, clear hints for iOS / unsupported / blocked), Log in with QR code (login page), approve page, Scan QR login in the dashboard menu. Admin: **Engagement → Notifications** (compose with live reach count, history with delivery counts, "Run reminders now"); admin validation errors now name the field.
- The global rate limiter now skips WebSocket events (they have their own Redis limits).

**Tests:** types 41 (+ notification/QR schemas, UA summary); API unit 168 (+ endpoint allowlist, reminder copy, QR state machine with single-use and disabled accounts); web unit 27 (+ scanned-URL parsing, QR route access); admin unit 9. API e2e 107 (9 new): a local HTTP server stands in for the push service and receives real aes128gcm-encrypted, VAPID-signed messages; subscriptions/preferences/unsubscribe; 410 cleanup; broadcasts honour exam audience, opt-outs, permissions, exam scopes and same-site URLs, with audit; each reminder kind sent once; QR login over a real Socket.IO client (scan notice, approve, single use, wrong/spent codes, separate desktop session, reject, refresh, per-IP limit). Web Playwright: phone + desktop browser contexts complete a QR login and a denial. Admin Playwright: send to one exam's students, off-site URL refused. Production build checked: service worker active, offline fallback in both languages, no private pages or API responses in runtime caches.

**Env:** API `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; web `NEXT_PUBLIC_ENABLE_SW`.

**Known issues / notes**

- Real delivery through Google/Mozilla/Apple push services wasn't exercised automatically (headless browsers have no push service); test once in Chrome on a production build or the deployed site.
- Run `pnpm --filter @repo/api db:seed` after pulling, so Super Admin and Admin get the new `notifications.send` permission.
- Push needs HTTPS in production (browsers allow it on `localhost` only). iOS supports it only from the installed home-screen app (16.4+).
- The service worker precaches ~1.5 MB of app files after the first visit (background download).
- QR codes are tied to one API process (socket ids live in memory); fine for the single API container. Several API replicas would need the Socket.IO Redis adapter.
- Broadcasts are one language (the admin writes them); reminders are bilingual.

## Phase 9: Marketing site and SEO (done)

**Done**

- Exam page content (migration `add_exam_marketing_content`): `summary` / `summary_hi`, `pattern` (bilingual label/value rows) and `faqs` (bilingual Q&A) JSON columns on `exams`; validated on write, malformed rows dropped on read. Starter copy seeded once (`exam-content` seeder) with general facts only; the page tells visitors to check the official notification.
- API: `/exams` and `/content/exams/:slug` include the new fields; `GET|PUT /admin/exams/:id/content` (`content.manage`, audited); `POST /public/contact` (validated, honeypot, 5/hour per IP) → email to `CONTACT_EMAIL` with reply-to = sender (HTML escaped, nothing stored). The mail templates' `esc` helper is now exported for reuse.
- Web pages: richer home (exams, features, how it works, FAQ, CTA), `/about`, `/exams` (list), `/exams/[slug]` (summary, pattern, syllabus, free tests, notes, FAQ; now ISR 5 min and fetched without cookies), `/contact` (form + direct details), `/privacy`, `/terms`, `/refund-policy` (written to match how the app actually works: full refunds within `NEXT_PUBLIC_REFUND_DAYS`, no auto-renewal, points returned, account deletion = deactivation). Site footer with legal links on every public page; Exams link in the header.
- SEO: `pageMetadata` now sets description, Open Graph (+ default generated OG image per locale) and Twitter card besides canonical + hreflang; `app/sitemap.ts` (all public pages × both locales with hreflang alternates, exams and leaderboards; no profiles), `app/robots.ts` (blocks everything unless `NEXT_PUBLIC_SITE_URL` is https; in production blocks private areas only), JSON-LD: EducationalOrganization + WebSite + FAQPage (home), Course + BreadcrumbList + FAQPage (exam), ItemList (exams), BreadcrumbList (about, contact, legal). App icon.
- Admin: **Content → Exam pages** — edit summary, pattern rows and FAQs in both languages.
- Business details for footer/contact/policies/structured data come from `NEXT_PUBLIC_*` env vars (`lib/site.ts`).
- Performance: the Devanagari font is no longer preloaded (English pages don't need it); leaderboard top-3 colour and avatar initials meet contrast.

**Lighthouse** (production build, mobile simulation, local): performance 94 on home/pricing/leaderboard/contact (en), 89–90 on exam pages and Hindi pages; accessibility 100; best practices 100; SEO 66 locally only because `robots.txt` blocks crawling off-production — every other SEO audit passes. Observed LCP locally ≈ 0.1 s; the simulated 3–3.7 s comes from ~460 KB total weight on slow 4G.

**Tests:** types 35 (+ contact schema, JSON row parsing); web unit 23 (+ robots rules, page metadata); API e2e 98 (3 new: exam content public + permissions + validation + audit + malformed-row filtering; contact email with reply-to and escaping; validation, honeypot, rate limit). Web Playwright: home → exams → exam page (pattern, FAQ, JSON-LD) → legal pages via footer → Hindi notice → sitemap; contact form → Mailpit. Admin Playwright: add/remove an exam FAQ (half-filled row rejected).

**Env:** API `CONTACT_EMAIL`; web `NEXT_PUBLIC_BUSINESS_NAME`, `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_BUSINESS_ADDRESS`, `NEXT_PUBLIC_REFUND_DAYS`.

**Known issues / notes**

- **Have the legal pages reviewed** before going live, and fill in the real legal name, address and phone (Razorpay checks these). Policies are English only; the Hindi pages say the English version is binding.
- Blog (optional in the spec) not built.
- Pages that list exams are built when the API is reachable; if it's down at build time they start empty and fill in on the next 5-minute revalidation.
- The exam page shows premium items as "Premium" to everyone (it's cached without cookies); access is checked when opened.
- Hindi and exam pages score 89–90 on simulated mobile performance; next lever is trimming client JS on public pages.
- `.claude/launch.json` has a `prod-web` config (production API + web) used for Lighthouse.

## Phase 8: Public profiles and leaderboards (done)

**Done**

- Tables (migration `add_leaderboards_user_stats_profile_hiding`): `leaderboard_entries` (exam × period × period start × user → score, rank, tests), `user_stats` (per user and exam: tests, average %, accuracy, best per-test rank, current streak), and `hidden_at` / `hidden_reason` / `hidden_by_id` on `user_profiles` for moderation.
- **Scoring:** score = sum of percentage marks over ranked attempts in the period (first attempts only, negative totals floor at 0). Ties break on accuracy and then share the rank (`RANK()`). Periods are in IST: week starts Monday 00:00, month on the 1st; `all_time` too. The current and previous week/month are rebuilt, so late edits to last week are picked up.
- **Job:** `leaderboards` queue rebuilds every board and the stats every 15 minutes, plus once at startup, each in a single SQL transaction (delete + `INSERT … SELECT … RANK() OVER`). Admin "Recompute now" queues it immediately; `pnpm --filter @repo/api cli leaderboards:recompute` rebuilds in-process.
- **Privacy:** public endpoints return whitelisted DTOs only (never email, phone or internal ids). `showOnLeaderboard=false` or a hidden profile → the row stays (ranks don't shift) but shows as anonymous. Username/profile link only for public profiles; district only with `showDistrict`. Profiles: private → only username + "private"; `showScores=false` → no stats or recent tests; hidden, blocked or deleted → 404.
- API: `GET /public/leaderboards/:examSlug?period&page`, `GET /public/profiles/:username` (public, 60/min, `Cache-Control: max-age=60`), `GET /me/rank`.
- Web: `/leaderboard` (exam list) and `/leaderboard/[examSlug]` (week/month/all-time tabs, paging, indexable, ISR 60 s); `/u/[username]` (stats per exam, ranks, recent tests, share button; ISR 5 min; `noindex`) with a generated Open Graph image; "My rank" card on the dashboard; "View public profile" on the profile page; Leaderboard in the header and sidebar. en + hi.
- Admin: user detail → Public profile card (hide with a required reason / unhide, audited), **Students → Reserved usernames** (add, search, release; taken names refused; admins can't rename a student to a reserved name), **Students → Leaderboards** (explanation + Recompute now).
- Reserved-usernames seeder now runs once, so names an admin releases aren't re-added on the next seed.

**Tests:** types 32 (+ IST period starts); API unit 157 (+ periods to build / IST day); API e2e 95 (4 new: ranking, ties and anonymous rows with no leaks; public profile privacy modes and 404s; my rank; admin hide/unhide, reserved names, rename guard, recompute permission + audit). Web Playwright: take a test → recompute → dashboard rank → public board (signed out, no emails) → profile page `noindex` → unknown profile 404. Admin Playwright: hide/unhide a profile, reserve/release a name (taken name refused), recompute.

**Known issues / notes**

- Boards are up to 15 minutes behind (plus up to 60 s of page caching).
- Streaks count IST days with at least one submitted attempt (any attempt, not only ranked ones); a streak survives until the end of the next day.
- No avatar on the OG image yet (text and stats only); OG text is English.

## Phase 7: Referrals, affiliates and points (done)

**Done**

- Tables (migration `add_referrals_affiliates_points`): `referrals` (one per referee, status pending → qualified → rewarded | rejected, hold, fraud flags, review fields), `affiliates`, `point_transactions` (append-only ledger), `settings` (key → JSON). Hand-added CHECK constraints (points ≠ 0, 0 ≤ remaining ≤ points, discount ≤ 90%) and a backfill of referrals for users who signed up with a code before.
- **Signup:** a student's code creates a pending referral (email and Google). Fraud flags (look-alike email incl. Gmail dots/+tags, referrer's IP, referrer's IP + browser, ≥3 referral signups from one IP in 24h) don't block signup; they hold the reward until an admin approves. Self-referral and inactive referrers are ignored. An affiliate code is just kept on the user.
- **Discounts:** first purchase only (no earlier paid/refunded order): `referee_discount_percent` for referrals, the affiliate's own percent for affiliate codes. Stored on the order (`discountPaise`, `referralCodeUsed`).
- **Rewards:** the referee's first paid order qualifies the referral inside the payment transaction; points are held `referral_hold_days`, then paid by an hourly job (flagged ones only after approval). A refund before payout rejects the referral; after payout the unspent reward is clawed back.
- **Points ledger:** positive rows are lots spent soonest-expiry-first; debits record which lots they used, so reversals restore the same lots. All writes per user are serialised with a Postgres advisory lock (tested: 3 parallel 60-point spends on 100 points → exactly one succeeds). Nightly FIFO expiry job (00:30 IST). Points can't be withdrawn.
- **Checkout:** `GET /checkout/quote` shows discount + points before paying; `usePoints` redeems up to `max_redeem_percent` (never below the ₹1 gateway minimum). Points are reserved when the order is created, returned if payment fails, the order is abandoned (2h job) or refunded; a late payment on an abandoned order re-reserves what's available. Conversion rate stored on the order.
- Jobs: BullMQ job schedulers on the `rewards` queue (expire points nightly, release referrals hourly, release abandoned orders' points every 30 min). Not registered under `NODE_ENV=test`; tests call the services directly.
- Web: `/r/[code]` landing ("Meena invited you — 10% off"; the proxy saves the code cookie), `/dashboard/refer` (link, code, copy, WhatsApp share, stats, recent referrals by first name), `/dashboard/points` (balance, value, expiring soon, history), points toggle + discount line at checkout, points badge in the dashboard header. en + hi.
- Admin: Rewards menu — Referrals (flagged queue, approve/reject with reason), Affiliates (CRUD + signups/paid orders/revenue), Points (look up a student, adjust ± with reason), Referral & points settings. All changes audited.
- Dev-only `x-dev-skip-throttle` header (honoured only with `NODE_ENV=development`) so the Playwright suites can sign up more than 5 accounts a minute; both Playwright configs send it.

**Tests:** API unit 155 (+ referral flags, settings fallback/cache, `usablePoints`); API e2e 91 (10 new: referral + flags, discount/hold/payout idempotency, flagged approve/reject, refund before/after payout, redeem/fail/refund point return, abandoned-order release + late payment, FIFO + expiry, concurrent overspend, affiliates, settings/permissions/audit). Web Playwright: invite link → discounted checkout → referrer sees "on hold". Admin Playwright: affiliate, points adjust (incl. overspend error), settings, referrals page.

**Settings defaults:** 1 point = ₹1, max 20% of an order in points, points expire after 365 days, 50 points per referral, 10% referee discount, 7-day hold.

**Known issues / notes**

- Clawback only takes back unspent referral points; points already spent stay spent.
- Points restored to a lot that expired meanwhile are expired again by the nightly job.
- Points sources `test`, `streak`, `profile` exist in the schema but nothing awards them yet.
- Affiliate codes share a namespace with student codes (checked when an affiliate is created); a newly generated student code isn't checked against existing affiliate codes (unlikely to collide; if it did, the student's code wins).

## Phase 6: Plans, payments and subscriptions (done)

**Done**

- Tables (migration `create_plans_orders_subscriptions`, all FKs RESTRICT): `plans` (exam-specific or all-exams), `orders` (price snapshot in paise: base, discount, points, tax, amount; status created → paid | failed → refunded), `payments`, `payment_events` (unique gateway event id = webhook dedupe), `subscriptions` (purchase or manual, active | revoked), `refunds`. Hand-written `order_receipt_seq` → receipt numbers `RCPT-000001`.
- `PaymentGateway` interface (`createOrder`, signature/webhook verification, `fetchPayment`, `refund`): `RazorpayGateway` (REST via fetch, HMAC-SHA256, timing-safe compare) and `MockGateway` (dev/tests; refused when `NODE_ENV=production`). Picked by `PAYMENT_GATEWAY`.
- Order flow: price always read from the DB; email must be verified. Completion via `POST /orders/:id/verify` (signature **and** server-to-server payment fetch) or the webhook (raw body signature) — both call the same idempotent `fulfil` (order row lock `FOR UPDATE`, amount check, single receipt number, subscription stacked after any time left). Failed payments mark the order failed; retry creates a new order.
- `order.paid` event (@nestjs/event-emitter) → receipt email with a PDF attachment (pdfkit). Receipts also downloadable by the student and admins.
- `SubscriptionService.hasActiveSubscription` is real now: premium tests/notes/PDFs unlock on purchase and lock again on refund/revoke/expiry.
- Refunds: full refund by `refunds.create`; access revoked when the gateway confirms (`refund.processed` webhook or immediately with the mock).
- Web: `/pricing`, `/plans/[slug]`, `/checkout/[planId]` (Razorpay Checkout script, or a test-payment dialog with the mock gateway), `/checkout/success|failed` (polls the order), `/dashboard/orders` (current plan, history, receipts); "See plans" on locked content; Pricing link in the header. en + hi.
- Admin: Commerce menu — Plans (CRUD, `plans.manage`), Orders (search by email/RPX id/receipt/gateway id, detail with payments, refund button), Subscriptions (grant/extend/revoke with reason, audited), Refunds; revenue tiles + 30-day bar strip on the dashboard (`orders.read`).
- Demo plans seeded in non-production (`RPSC Programmer — 6 months` ₹499, `All exams — 1 year` ₹999).

**Tests:** API unit 146 (pricing/stacking, gateways + signatures, receipt PDF, subscription checks, env rules); API e2e 81 (10 new: verified email required, purchase → premium unlocked + receipt email, verify/webhook replay idempotency, forged signature + amount mismatch, fail then retry, stacking, refunds + permissions, grant/extend/revoke audited, stats, public plans). Web Playwright: buy with mock gateway (fail → retry → success → premium unlocked → orders/receipt). Admin Playwright: create plan → grant → revoke → revenue tiles.

**Env:** `PAYMENT_GATEWAY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `BUSINESS_NAME` (see README → Payments).

**Known issues / notes**

- Real Razorpay test mode needs your test keys and a public webhook URL; webhooks can't reach localhost until the tunnel in Phase 11. The verify endpoint still completes orders without the webhook.
- Only full refunds. GST/tax is 0 for now (column exists); add when the business is GST-registered.
- Abandoned `created` orders are kept (hidden by default in admin); a cleanup job can come later.

## Phase 5: Content and tests (done)

**Schema** (`content.prisma`, migrations reviewed):

- `create_content_and_tests` — subjects, topics (per exam, slugs unique per parent), notes (sanitised HTML, one row per language), files (PDFs via the storage adapter), questions (MCQ, options JSON, correct option, explanation, difficulty, language, source), tests (duration, marks/negative marks as decimals, free flag, availability window), test_questions (ordered), test_attempts (answers JSON, answer-key snapshot, score breakdown, `is_ranked`, auto-submit flag, deadline). Notes/files/questions/tests are soft-deletable and carry the review workflow fields.
- `one_in_progress_attempt_per_test` — hand-written partial unique index (`WHERE status = 'in_progress'`). Verified Prisma sees no drift.

**Workflow:** `draft → in_review → published` (+ reject with note, unpublish). Content Managers create/edit/submit; only `content.publish` publishes/rejects/unpublishes (a publisher may publish straight from draft). Editing something in review returns it to draft; published content must be unpublished first. Tests need ≥1 question and all of them published; questions in a live test can't be unpublished. Exam scopes enforced on every read/write; every action audited with before/after.

**Admin:** subjects/topics tree, question bank (filters, editor), CSV/XLSX import (validate whole file → per-row errors → all-or-nothing import as drafts; template download), notes editor (Tiptap → server-side `sanitize-html` allow-list), PDF upload (25 MB, `%PDF-` magic check, private key, signed preview), test builder (settings, schedule, add/reorder published questions), workflow buttons per permission. `AdminAccessModule` makes admin guards/audit available to feature modules.

**Students:**

- Public: `/exams/[slug]` (tests, syllabus, notes, PDFs with free/premium badges), `/exams/[slug]/notes/[id]` (free notes indexable; premium → locked card).
- Signed in: `/tests` (tests for target exams + recent attempts), `/tests/[id]` (instructions), `/attempts/[id]` (full-screen: server-corrected timer, question palette, mark-for-review, keyboard shortcuts, debounced autosave with offline retry, leave warning, submit confirmation, auto-submit at 0), `/results/[id]` (score, rank & percentile, breakdown, solutions with filters), `/notes`, `/files/[id]` (browser PDF viewer on a 10-minute signed URL).
- Attempts: server-enforced deadline (+30 s network grace), resume instead of duplicate, answers never sent while running, scoring in integer hundredths, answer key snapshotted at submit, BullMQ delayed job finalises abandoned attempts (idempotent with lazy finalisation).
- Rank: `RANK() OVER (PARTITION BY test_id ORDER BY score DESC, time_taken_sec ASC)` over first attempts via `$queryRaw` (TypedSQL would need a DB connection during `prisma generate`; can switch later).
- `SubscriptionService` (stub: free = open, paid = `SUBSCRIPTION_REQUIRED` / `LOGIN_REQUIRED`) + `SubscriptionGuard` on attempt start. Phase 6 only replaces `hasActiveSubscription`.

**Demo content:** dev-only, run-once seeder `demo-content` (3 subjects, 12 original practice questions incl. one Hindi, a free and a premium test, 3 notes) for RPSC Programmer.

**Tests:** API 132 unit (workflow, sanitiser, scoring, import parser, subscription stub, …) + 71 e2e (14 content: workflow & permissions, review notes, sanitising, exam scopes, test publish rules, import, PDF checks + signed URLs, test taking/resume/autosave/scoring, ranking & retakes, timeout finalisation, concurrent starts, paid locks, schedule, public pages). Web 19 unit + 5 Playwright (incl. taking the free mock test end to end). Admin 7 unit + 2 Playwright (incl. subject → question → publish → test → publish → visible to students → audited).

**Verified in a browser:** took the free mock test as a student (answers persisted across reload, score 4.34 = 5 − 2 × 0.33, rank, solutions filter), premium note locked, free note rendering, Hindi exam page, admin question bank and test builder.

**Notes / known gaps**

- No combined "review queue" page yet — filter lists by status "In review".
- Questions are text only (no images/formulas yet); notes have no image upload yet.
- Notes in two languages are separate rows (no translation link).
- The public header still shows Sign in/Create account to signed-in users (Phase 9 header).
- PDF viewer uses the browser's built-in viewer (iframe); pdf.js could come later if needed.
- Next.js `next dev` writes `AGENTS.md` into each app; they're committed so the tree stays clean.

## Phase 4: Admin access control and admin panel (done)

**Schema** (two migrations, SQL reviewed):

- `add_session_audience` — `refresh_tokens.audience` (`user` | `admin`) + index. Existing sessions default to `user`.
- `create_admin_access_control` — `admin.prisma`: roles (is_system), permissions, role_permissions, admin_profiles (role, invited_by, status, encrypted TOTP secret, last TOTP step, last_login_at), admin_exam_scopes (none = all exams), admin_invites (token hash, 48 h, exam ids), audit_logs (admin, action, entity, before/after JSON, ip, user agent, request id).

**Permissions:** keys + system roles defined once in `packages/types/src/permissions.ts` (13 keys: the spec's 12 + `audit.read`). Seeder `permissions-and-roles` syncs keys and the 5 built-in roles on every `db:seed`; built-in roles are read-only in the UI.

**Admin auth (API, `/api/v1/admin/*`):**

- Separate audience: admin access tokens (`typ: admin-access`), cookies (`admin_access_token`, `admin_refresh_token` scoped to `/api/v1/admin/auth`, `admin_has_session`), sessions. Student tokens can't reach admin APIs and vice versa.
- Login = password → short-lived challenge JWT → TOTP code → session. No Google.
- Invite → `/invite?token=` (48 h, single use, one open invite per email) → name + password → setup JWT → `2fa/setup` (QR rendered server-side) → `2fa/verify` → active + signed in. Existing student emails are upgraded to admin.
- TOTP: otplib, ±1 step drift, codes single-use (`last_totp_step`, atomic update). Secrets AES-256-GCM encrypted with `TWO_FACTOR_ENCRYPTION_KEY`.
- Every admin request re-checks session, status, 2FA and loads the role's permissions fresh → role changes and deactivation apply immediately.
- `@AdminController()` (guards + audit), `@RequirePermissions()`, `PermissionsGuard`, `@AdminPublic()`, `@CurrentAdmin()`, exam-scope helpers.
- Rules: no changing your own role/scopes/status, no editing a role you hold, no granting permissions you lack (roles, invites, role changes), no acting on an admin above you, last active Super Admin can't be demoted or deactivated, built-in roles can't be edited/deleted, roles in use can't be deleted.
- `AuditInterceptor` records every successful admin write (handler-named actions, before/after, credentials redacted); sign-ins, failed logins, failed 2FA and logouts are audited explicitly.
- First Super Admin: `pnpm --filter @repo/api cli admin:invite-super you@example.com` (prints and emails the invite link).

**Admin APIs:** `auth/*` (login, otp, invites, 2fa, refresh, logout, me, sessions, password with TOTP), `admins` (list, invites, role, exam scopes, deactivate/reactivate), `roles` (+ permission catalog), `users` (search by name/email/username/phone/RPX id, detail, edit, block/unblock → sessions revoked), `audit-logs` (filters), `exams`.

**Admin app (`apps/admin`):** login with TOTP step, invite acceptance, 2FA setup (QR + manual key), silent refresh, permission-aware sidebar (Content Manager sees only content items), dashboard (role/permissions), `/admins`, `/roles`, `/roles/new`, `/roles/[id]`, `/users`, `/users/[publicId]`, `/activity-log`, `/account/security`. Proxy redirects; whole app noindex.

**Tests:** 113 API unit (incl. TOTP replay/drift, secret box, permissions guard, exam scopes, privilege rules, redaction, session audiences) + 57 API e2e (13 admin: bootstrap, TOTP login + replay, audience separation, Content Manager scope + audit trail, escalation rules, built-in roles, last Super Admin, deactivation, invites, student management). Admin app: 7 unit + Playwright e2e of the "done when" (CLI bootstrap → invite Content Manager → 2FA enrolment in the browser → content-only menu → TOTP sign-in → actions in the activity log).

**Decisions / notes**

- Content menu items are visible but disabled ("soon") until Phase 5.
- Throttling for admin login/OTP is per IP (5/min) on top of single-use codes.
- Lost authenticator: re-invite the admin (reset 2FA) — a self-service recovery-codes flow can come later.
- Back up `TWO_FACTOR_ENCRYPTION_KEY`; losing/changing it forces every admin to re-enrol.
- `audit_logs` has `updated_at` only for the global convention; rows are never updated.
- Playwright admin e2e writes to the dev database (unique emails).
- `.claude/launch.json` now picks Node 24 from `~/.nvm` if present.

## Phase 3: Web app foundation (done)

**i18n:** next-intl 4 with `/en` and `/hi` (always prefixed), `i18n/{routing,request,navigation}.ts`, typed messages (`global.d.ts`), `messages/{en,hi}.json` (key parity enforced by a test), language switcher, `hreflang` via `Link` headers and `alternates` metadata, `lang="hi-IN"/"en-IN"`. Inter + Noto Sans Devanagari via `next/font` (downloaded at build, self-hosted).

**Routing:** `(marketing)` home placeholder, `(auth)` login / register / forgot-password / reset-password / verify-email, `(dashboard)` dashboard / profile / settings, plus `/onboarding` and `/refresh`. `[locale]/error.tsx` and `not-found.tsx`.

**Auth in the browser:**

- `proxy.ts` (Next 16's renamed middleware): locale routing, `?ref=CODE` → `ref_code` cookie (30 days), optimistic redirects (`lib/route-access.ts`): protected page without access cookie → `/refresh` if the API's new `has_session` hint cookie exists, else `/login?next=…`; signed-in users skip login/register.
- API change: `has_session` hint cookie (path `/`, not a credential) set/cleared with the auth cookies — the proxy can't see the path-scoped refresh cookie.
- `lib/api/client.ts`: `fetch` with credentials, one shared silent refresh on 401 (handles `REFRESH_RACE`), retry once, redirect to login when the session is gone.
- `lib/api/server.ts`: Server Components forward cookies + `x-request-id`; `getMe()` deduped per render; 5 s timeout on server-side API calls.
- Forms: react-hook-form + the shared Zod schemas; API field errors map onto inputs; translated per-field messages (`Validation.*`) instead of Zod's English text.

**Pages:** register (Google button, referral prefill from `?ref=` or cookie), login (`?next=` + Google errors), forgot/reset, verify-email (single-use guard), onboarding (target exams, language → switches UI locale, district), dashboard shell (sidebar, mobile sheet, user menu, language switcher), dashboard (verify banner + resend, completion widget, my exams), profile (avatar upload/remove, live username availability, profile fields), settings (exams, language, change/set password, connect/disconnect Google with result toast, sessions with device labels + revoke + sign out everywhere, privacy switches, delete account dialog).

**UI package:** shadcn components added to `packages/ui` (input, label, checkbox, select, switch, avatar, dropdown-menu, separator, badge, progress, alert, alert-dialog, sonner, sheet, skeleton, radio-group, textarea, tooltip); `toast` re-exported from `@repo/ui/components/sonner`.

**Tests:** 18 web unit tests (route decisions, `safeNext`, translation parity/placeholders, UA labels, API client refresh/dedupe/race/expiry). 3 Playwright e2e (local Chrome, no browser download): sign up → onboard → verify via Mailpit → edit profile → sign out → protected redirect → sign in back to `next`; forgot → reset via email → sign in; Hindi UI + language switch + referral prefill.

**Verified in a browser:** register via referral link, onboarding switching to Hindi, verify banner disappearing after the emailed link, username availability (reserved/available), avatar upload, settings sections, sign out/in with Hindi error message, silent refresh page, mobile layout.

**Bugs found while testing (fixed):** shared refresh promise was cleared on a timer (stale result reuse); blank `API_INTERNAL_URL=` was treated as set; relative times needed an explicit `now`; username status compared against the stale username; brand wrapped on mobile.

**Notes**

- Running `pnpm build` while `pnpm dev` runs rebuilds the API's `dist/` under the dev server; stop dev first (or build only what you need with `--filter`).
- The Hindi copy is a first draft by Claude; have a native speaker review wording.
- Home page exam list is ISR (5 min); the full marketing site is Phase 9.
- Playwright e2e write to the dev database (unique emails per run).

## Phase 2: Users, profiles and authentication (done)

**Schema** (migrations reviewed before applying):

- `add_user_public_id_sequence` — hand-written (`--create-only`): `user_public_id_seq` starting at 100001.
- `create_users_auth_and_exams` — `user.prisma` (users, user_profiles, user_target_exams, reserved_usernames), `auth.prisma` (oauth_accounts, refresh_tokens, verification_tokens), `exam.prisma` (exams). `users.public_id` defaults to `'RPX-' || nextval(...)`.
- `User` is soft-deletable (registered in `SOFT_DELETE_MODELS`).

**Auth** (`src/auth/`):

- Register (auto sign-in + verify email), login (constant-time for unknown emails), verify / resend, forgot / reset (reset also verifies the email and signs out everywhere), change password (signs out other devices), set password (Google-only accounts).
- Access JWT (15 min, HS256) + opaque refresh token (30 days, SHA-256 hashed in DB), both httpOnly SameSite=Lax cookies; refresh cookie scoped to `/api/v1/auth`. Bearer header also accepted.
- Sessions = refresh-token families. Rotation on every refresh; replaying a rotated token revokes the session (15 s grace window for two tabs refreshing at once). Every request checks the session is live, so logout / deactivation is immediate.
- `GET /auth/sessions`, `DELETE /auth/sessions/:id`, `POST /auth/logout`, `POST /auth/logout-all`.
- Global `JwtAuthGuard` (deny by default, `@Public()` to opt out), `@CurrentUser()` / `@OptionalUser()`.
- Google OAuth (Passport): signed `state` (mode, referral code, redirect path, link user) + nonce cookie against login CSRF; same-site redirect paths only. Decision table: existing link → sign in; same verified email → link + sign in; else create. Unverified Google emails never link or create. Connect from settings (`?mode=link`) and disconnect (`DELETE /auth/google`, only with a password set).
- Per-route rate limits on register/login/forgot/resend/etc.

**Profiles** (`src/users/`): `GET /me`, `GET/PATCH /me/profile`, `POST /me/onboarding`, `PUT /me/target-exams`, `GET /me/username-availability`, `POST/DELETE /me/avatar` (sharp → 256 px WebP, metadata stripped, 5 MB / 40 MP limits), `DELETE /me` (soft delete, password or "DELETE" confirmation). Profile completion % (10 equal items). Default username and referral code generated at signup (`rajesh4821`, `RAJESH4K`).

**Also:** `GET /exams` (public); seeders `exams` (3 exams) and `reserved-usernames`; bilingual (en/hi) verify and reset emails; storage adapter gained `getPublicUrl()` for `public/*` keys (local: unsigned `/files/public/...`, S3: bucket or `S3_PUBLIC_BASE_URL`); `TRUST_PROXY`, cookie-parser, `x-powered-by` off.

**Tests:** 93 API unit tests (sessions/rotation branches, passwords, OAuth state, identifiers, avatar processing, profile completion, Prisma error parsing, env) + 44 e2e tests including register → verify → login → refresh → logout, refresh-token reuse detection, sessions, password reset/change, referral linking, Google sign-up / linking by verified email / CSRF / cancel / open-redirect / connect & disconnect, profile, username rules, avatar upload, account deletion. Google e2e uses a fake Passport strategy under the same name; emails are read back from Mailpit.

**Verified live:** register → cookies → `/me` → refresh → logout against the dev DB; Hindi verify email in Mailpit; Google routes answer 503 until configured.

**Decisions / notes**

- Profile stores `avatar_key`, not `avatar_url`: URLs depend on the storage driver, so the API builds them.
- `refresh_tokens` has `family_id`, `rotated_at`, `session_started_at` on top of the spec's columns (needed for rotation and reuse detection).
- Login is allowed before email verification; features that need a verified email (payments) will check `emailVerified`.
- Deleted accounts keep their email reserved (prevents referral abuse); re-registering returns `EMAIL_TAKEN`.
- Districts: 41 (post-Dec-2024 list) in `@repo/types`, stored by slug — edit the list if the state changes it.
- With the pg driver adapter, Prisma 7 unique-violation errors only name the index; `uniqueTarget()` derives the column from it.
- Prisma 7 `migrate dev` does not run `generate`; run `pnpm db:generate` (Turbo also does it before build/dev/test).
- e2e skip rate limits unless a test sends `x-e2e-throttle` (only possible with `NODE_ENV=test`).

## Phase 1: API foundation (done)

**Done**

- **Config:** `@nestjs/config` + one Zod schema for every env var (`src/config/env.schema.ts`); typed `AppConfigService.get()`. The API won't start with invalid config. Blank `KEY=` values count as unset.
- **Prisma 7.10:** `prisma.config.ts` → schema folder `prisma/schema/` (`schema.prisma` = generator/datasource, `system.prisma` = `SeedRun`). ESM `prisma-client` generator into `src/generated/prisma` (gitignored, generated by a Turbo `db:generate` task before build/dev/lint/test). `@prisma/adapter-pg` driver adapter. First migration `create_seed_runs` (SQL reviewed before applying).
- **PrismaService:** global, connects on init, disconnects on shutdown. `prisma.db.*` = soft-delete-filtered client; `prisma.*` = raw client (raw SQL, transactions, admin views).
- **Soft delete extension:** adds `deletedAt: null` to reads of models listed in `SOFT_DELETE_MODELS` (empty until Phase 2). Opt out by mentioning `deletedAt` in `where`. Does not filter nested `include`s.
- **Common layer:** `{ data }` / `{ data, meta }` / `{ error }` envelopes (types in `@repo/types`), `AllExceptionsFilter` (maps Prisma P2002 → 409, P2025 → 404, hides 500 details), global `ZodValidationPipe` + `createZodDto()` for shared schemas, `Paginated` + `toSkipTake`, `@RawResponse()` opt-out, request IDs (`X-Request-Id` reused if safe, echoed, in logs and errors), pino logging (pretty in dev, JSON in prod, credentials redacted), `@nestjs/throttler` (120/min default), Swagger at `/api/docs` outside production.
- **Health:** `GET /api/v1/health` checks Postgres and Redis (2s timeout each); 503 if any is down.
- **Redis + BullMQ:** global ioredis client (`REDIS` token); BullMQ with prefix `edu`, 5 attempts with exponential backoff, bounded job history.
- **Mail:** `MailService.enqueue()` → `mail` queue → `MailProcessor` → Nodemailer SMTP (Mailpit in dev). Optional dedupe id.
- **CLI** (`src/cli.ts`): `seed [name]`, `mail:test <to>`, `storage:test`. Builds to `dist-cli/` so it never disturbs a running `pnpm dev`.
- **Seed system:** ordered `SEEDERS` list (empty), seeders must be idempotent; `once: true` seeders are skipped after their first recorded run in `seed_runs`.
- **Tests:** 60 API unit tests, 16 e2e tests (health, envelopes, validation, request ids, 500 masking, 429, test DB, mail → Mailpit, storage). E2E uses DB `edu_test` and Redis DB 1.

**Verified live:** migration applied; health shows database/Redis up; `mail:test` email arrived in Mailpit; `storage:test` file saved to disk and served by its signed URL.

**Known issues / notes**

- Throttler counters are in memory (fine for one API container). Move to Redis storage if the API ever runs as several replicas.
- Cross-field env rules (e.g. signing secret required for local storage) are reported only after all single-field errors are fixed (Zod runs refinements last).
- `trust proxy` isn't set yet; rate limiting by IP behind Cloudflare Tunnel needs it (Phase 11).
- UUID v7 ids are generated by Prisma, not by a DB default. Rows inserted with raw SQL must supply an id.

## Phase 0: Monorepo and infrastructure (done)

**Done**

- Turborepo + pnpm workspaces: `apps/{web,admin,api}`, `packages/{ui,types,config}`.
- Shared config: tsconfig presets, ESLint 9 flat configs (base / next / nest), Prettier.
- `packages/ui`: Tailwind v4 theme (shadcn neutral tokens), `cn()` helper, Button and Card; used by both Next apps.
- `packages/types`: Zod 4 schemas (`languageSchema`, `healthResponseSchema`), compiled to ESM `dist/`.
- `apps/api`: NestJS 12 (ESM), `/api/v1` prefix with URI versioning, CORS with credentials, `GET /api/v1/health`, unit + e2e tests (Vitest).
- `apps/web` and `apps/admin`: Next.js 16 placeholder pages. Admin sends `X-Robots-Tag: noindex`, sets robots metadata and serves a disallow-all `robots.txt`.
- `docker-compose.yml`: Postgres 17, Redis 7 (AOF), Mailpit. No object-storage container (see below).
- **Storage adapter** (pulled forward from Phase 1 by request): `StorageAdapter` interface injected via `STORAGE_ADAPTER`, chosen by `STORAGE_DRIVER`:
  - `local`: writes to `STORAGE_LOCAL_DIR` (atomic write + content-type sidecar), HMAC-signed expiring links served by `GET /api/v1/files/*key`.
  - `s3`: AWS S3 / S3-compatible via `@aws-sdk/client-s3`, presigned GET URLs, default AWS credential chain if no keys given.
  - Path-traversal-safe keys, shared by both drivers. 27 unit tests + 5 e2e tests.
- Turbo tasks: `dev`, `build`, `lint`, `typecheck`, `test`. All pass.

**Version notes**

- Node 24 is required (NestJS 12 CLI/schematics need Node ≥ 22.22).
- TypeScript is pinned to `~6.0` (TS 7 is not yet supported by typescript-eslint or ts-jest).
- ESLint is pinned to 9 (eslint-config-next's React plugins don't support ESLint 10 yet).
- Prisma's `latest` npm tag is an 8.0 RC; we use the latest stable 7.x (7.10.1).

**Decisions**

- **No MinIO.** Its Docker images can no longer be pulled and the upstream project is archived (Dec 2026). Wherever `PROMPT.md` says "MinIO", read "storage adapter" (local disk now, AWS S3 later).

**Known issues**

- No upload endpoint yet: the first one is avatar upload (Phase 2), with `sharp` → WebP.
