# Build Prompt: RPSC Technical Exam Prep Platform

You are building a production-grade exam-preparation platform for Rajasthan technical government exams (RPSC Programmer, RPSC ACP, DoIT Informatics Assistant; more exams such as RPSC Tax Assistant will be added later, so nothing may be hard-coded to these three).

I am the developer, learning NestJS hands-on. Explain non-obvious decisions briefly in code comments or in your phase summary.

## Working rules (follow strictly)

1. Work **one phase at a time**, in order. Do not start the next phase until I reply "next" (or similar).
2. At the start of each phase, show a short checklist of what you will build. At the end, give: what was built, commands to run, how to test it manually, and any env vars I must fill in.
3. Every phase must leave the project **running** (`pnpm dev` works, `docker compose up` works, migrations run cleanly, lint and type-check pass).
4. Database schema uses **Prisma with a multi-file schema**: one `.prisma` file per domain inside `apps/api/prisma/schema/` (e.g. `user.prisma`, `auth.prisma`, `admin.prisma`, `content.prisma`, `payment.prisma`, `referral.prisma`, `leaderboard.prisma`), with the generator/datasource in its own file. Every schema change gets its **own migration** via `prisma migrate dev --name <descriptive_name>`; review the generated SQL before applying. Never use `prisma db push` outside throwaway experiments. Never edit an applied migration; add a new one. Migrations are forward-only: to undo a change, create a new migration that reverses it.
5. Write unit tests for services that touch auth, money, points, ranks and permissions. Add an e2e test for each critical flow.
6. No secrets in code. Everything via `.env` with validation; keep `.env.example` updated.
7. Ask me before adding any paid or third-party SaaS. Prefer self-hostable tools.
8. Keep a `docs/PROGRESS.md` file updated after each phase (what is done, what is next, known issues).

## Tech stack (fixed)

- **Monorepo:** Turborepo + pnpm workspaces
- **Frontend:** Next.js (latest stable, App Router, TypeScript), Tailwind CSS, shadcn/ui
- **Backend:** NestJS (TypeScript), modular monolith (no microservices)
- **Database:** PostgreSQL + **Prisma** (latest stable; multi-file schema folder, configured per the current Prisma docs, e.g. `prisma.config.ts` pointing at `prisma/schema`). Use `$queryRaw` / TypedSQL where Prisma's query API is not enough (window functions, ranks).
- **Cache / queues:** Redis + BullMQ (emails, scheduled jobs)
- **File storage:** MinIO (S3-compatible, self-hosted); images processed with `sharp` to WebP
- **Auth:** Passport (local, jwt, google-oauth20), argon2 for password hashing
- **Validation:** Zod schemas in a shared package, reused by frontend forms and backend DTOs (or class-validator in API mirroring them)
- **Data fetching:** TanStack Query (admin and dashboard), Server Components for public pages
- **i18n:** next-intl with `/en` and `/hi`; UI copy in English and Hindi
- **Hosting:** everything in Docker on a local Mac mini, exposed via Cloudflare Tunnel (`cloudflared` container)

## Repository structure

```
apps/
  web/     Next.js: multi-page public site (SEO), auth pages, user dashboard, PWA
  admin/   Next.js: admin panel (noindex, client-heavy)
  api/     NestJS: all backend logic and auth
packages/
  ui/      shared shadcn/ui components + Tailwind preset
  types/   shared Zod schemas, DTO types, enums, permission keys
  config/  tsconfig, eslint, prettier
docker-compose.yml        postgres, redis, minio, mailpit (dev), api, web, admin, cloudflared
docker-compose.prod.yml
```

Domains (production): `yourdomain.com` (web), `admin.yourdomain.com`, `api.yourdomain.com`. Auth cookies are set on `.yourdomain.com`. In dev use `localhost` ports with correct CORS and cookie settings.

## Global conventions

- Internal IDs: `uuid`. All tables have `created_at`, `updated_at`; soft delete (`deleted_at`) where noted.
- Money is always **integer paise** (`amount_paise`), never floats. Prices always come from the database, never from the client.
- Points are integers. Balances are always computed from ledger tables, never stored as a mutable column.
- API: REST, versioned under `/api/v1`, consistent error format, global validation pipe, Swagger docs at `/api/docs` (dev only), `@nestjs/throttler` rate limiting.
- Logging with request IDs. Health check endpoint.

---

## Phase 0: Monorepo and infrastructure

- Initialise Turborepo + pnpm workspaces with `apps/web`, `apps/admin`, `apps/api` and `packages/ui`, `packages/types`, `packages/config`.
- Tailwind + shadcn/ui set up in `packages/ui`, consumed by both Next.js apps.
- `docker-compose.yml` with PostgreSQL, Redis, MinIO (with a bucket auto-created), Mailpit for dev email.
- Shared ESLint, Prettier, tsconfig. Turbo pipelines: `dev`, `build`, `lint`, `typecheck`, `test`.
- Root README with setup steps.

**Done when:** all three apps start with one command and show a placeholder page / health endpoint.

## Phase 1: API foundation

- NestJS config module with env validation.
- Prisma set up with the multi-file schema folder, a global `PrismaModule` / `PrismaService` (connect on init, graceful shutdown), and package scripts: `db:migrate` (migrate dev), `db:migrate:create` (`--create-only`, for hand-written SQL such as sequences), `db:deploy` (migrate deploy), `db:generate`, `db:studio`, `db:seed`.
- A Prisma client extension for soft delete (filter `deleted_at` on reads) where tables use it.
- Common layer: exception filter, response interceptor, request-ID middleware, pagination helper, logger.
- Redis + BullMQ setup, Mail module (Nodemailer → Mailpit in dev) with a queue for sending emails.
- Storage module wrapping MinIO (upload, signed URL, delete).
- Seed system (CLI command) — empty for now.

**Done when:** `pnpm --filter api db:migrate` works with the schema split across multiple files, a test email lands in Mailpit, a test upload lands in MinIO.

## Phase 2: Users, profiles and authentication

**Models (in `user.prisma` and `auth.prisma`; the `public_id` sequence is added with a `--create-only` migration containing raw SQL):**
- `users`: id, `public_id` (unique, human-readable e.g. `RPX-100245`, generated from a Postgres sequence), email (unique), password_hash (nullable for Google-only users), `user_type` (user | admin), `referral_code` (unique, short, random e.g. `RAJESH4K`), `referred_by_user_id` (nullable), is_active, email_verified_at, deleted_at.
- `user_profiles` (1:1): full_name, username (unique), avatar_url, bio, phone, phone_verified_at, qualification, district (Rajasthan districts list), city, preferred_language (en | hi), onboarding_completed_at, is_public (default true), show_scores, show_district, show_on_leaderboard.
- `oauth_accounts`: user_id, provider, provider_account_id (unique pair).
- `refresh_tokens`: user_id, token_hash, expires_at, user_agent, ip, revoked_at.
- `verification_tokens`: user_id, type (verify_email | reset_password), token_hash, expires_at, used_at.
- `reserved_usernames`: name.
- `exams`: id, name, slug, is_active (seed the three exams; needed for target exams).
- `user_target_exams`: user_id, exam_id.

**Auth features:**
- Register with email + password (+ optional referral code field — store the code now; reward logic comes in Phase 7). Email verification.
- Login with email + password.
- Google OAuth login. If a user with the same verified email exists, **link** the Google account instead of creating a duplicate. Pass the referral code through the OAuth `state` param.
- JWT access token (~15 min) + rotating refresh token (~30 days), both in **httpOnly, Secure, SameSite** cookies. Refresh-token reuse detection.
- Logout, logout from all devices, list active sessions.
- Forgot / reset password. "Set password" for Google-only users.
- Guards: `JwtAuthGuard`, current-user decorator.

**Profile APIs:** `GET/PATCH /me/profile`, avatar upload (resize + WebP), onboarding endpoint (target exams, language, district), username availability check, profile completion percentage.

**Done when:** e2e tests cover register → verify → login → refresh → logout, Google login and account linking.

## Phase 3: Web app foundation (apps/web)

- next-intl with `/en` and `/hi` routes, language switcher, `hreflang`.
- Route groups: `(marketing)` (placeholder home only for now), `(auth)` (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`), `(dashboard)` (`/dashboard`, `/profile`, `/settings`).
- Login and register pages with email/password and a "Continue with Google" button; referral code field auto-filled from a `?ref=` / cookie.
- Next.js middleware protecting dashboard routes; server-side fetch forwarding cookies; silent token refresh.
- Onboarding flow after first login (target exams, language, district).
- Dashboard shell (sidebar, header, profile-completion widget).
- Settings: profile edit + avatar, password / set password, linked accounts (connect/disconnect Google), active sessions, privacy toggles, delete account (soft delete).

**Done when:** a new user can sign up both ways, onboard, edit their profile and manage sessions.

## Phase 4: Admin access control and admin panel foundation

**Tables:** `roles` (is_system flag), `permissions` (key, group, description), `role_permissions`, `admin_profiles` (user_id, role_id, invited_by, status invited | active | deactivated, two_factor_secret encrypted, last_login_at), `admin_exam_scopes` (admin_user_id, exam_id; empty = all exams), `admin_invites` (email, role_id, token_hash, expires_at, accepted_at), `audit_logs` (admin_user_id, action, entity_type, entity_id, before jsonb, after jsonb, ip, created_at).

**Backend:**
- Permission keys defined once in `packages/types` (e.g. `users.read`, `users.update`, `content.manage`, `content.publish`, `plans.manage`, `orders.read`, `refunds.create`, `points.adjust`, `referrals.approve`, `affiliates.manage`, `admins.manage`, `settings.manage`).
- Seed system roles: **Super Admin** (all), **Admin** (all except `admins.manage`, `settings.manage`), **Content Manager** (content only, no publish), **Support**, **Finance**.
- `@RequirePermissions()` decorator + `PermissionsGuard`; exam-scope check for scoped admins.
- Invite flow: Super Admin invites by email → link (48h) → set password → **mandatory TOTP 2FA** (otplib) → active.
- Admin login: email + password + TOTP only (no Google). Deactivation revokes all sessions immediately.
- Rules: an admin cannot raise their own permissions; the last Super Admin cannot be removed. First Super Admin is created by a seed CLI command.
- Audit-log interceptor recording every admin write action.

**Admin app (apps/admin):** login + 2FA screens, layout with permission-aware sidebar (from `GET /admin/me`), `/admins` (list, invite, change role, deactivate), `/roles` (create/edit with permission checkboxes), `/users` and `/users/[publicId]` (full view, edit, block/unblock), `/activity-log` (filterable), `/account/security`. Whole app `noindex`.

**Done when:** I can invite a Content Manager, they set up 2FA, log in, and see only content-related menu items; their actions appear in the activity log.

## Phase 5: Content and tests

**Tables:** `subjects` and `topics` (per exam), `notes` (rich text, Hindi/English), `files` (PDFs in MinIO), `questions` (exam/subject/topic, type MCQ, options jsonb, correct answer, explanation, difficulty, language), `tests` (exam, title, duration, marks, negative marking, is_free, schedule), `test_questions`, `test_attempts` (user_id, test_id, attempt_no, answers jsonb, score, max_score, correct, wrong, time_taken_sec, `is_ranked` = true only for the first attempt, submitted_at).

- Content workflow: `draft → in_review → published`. Content Managers create and submit for review; only `content.publish` can publish. Respect exam scopes.
- Admin UI: subjects/topics, notes editor, PDF upload, question bank (bulk import from CSV/Excel), test builder.
- Web: exam pages, notes viewer, PDF viewer, test-taking UI (timer, palette, auto-submit), result page with solutions.
- Rank per test via Postgres `RANK() OVER (PARTITION BY test_id ORDER BY score DESC, time_taken_sec ASC)` over ranked attempts.
- Paid content is locked behind a `SubscriptionGuard` stub that Phase 6 will implement (free tests work now).

## Phase 6: Plans, payments and subscriptions

**Tables:** `plans` (exam_id nullable, name, slug, price_paise, duration_days, is_active), `orders` (user_id, plan_id, amount_paise, discount_paise, points_used, points_discount_paise, tax_paise default 0, currency, status created | paid | failed | refunded, gateway, gateway_order_id, receipt_no, referral_code_used), `payments` (order_id, gateway_payment_id, method, status, raw_response jsonb), `payment_events` (gateway_event_id unique, type, payload jsonb, processed_at), `subscriptions` (user_id, plan_id, order_id, starts_at, ends_at, status).

- `PaymentGateway` interface (`createOrder`, `verifyPaymentSignature`, `verifyWebhook`, `refund`) with a **Razorpay** implementation first; gateway chosen via `PAYMENT_GATEWAY` env.
- Flow: create order (price from DB) → frontend checkout → verify signature (for instant UI) → **webhook is the source of truth** (raw body enabled, signature verified, idempotent via `payment_events`) → activate subscription → emit `order.paid` event (`@nestjs/event-emitter`) → receipt email + PDF receipt (no GST for now; keep fields ready).
- Implement the real `SubscriptionGuard`.
- Web: `/pricing`, `/plans/[slug]`, `/checkout/[planId]`, success/failed pages, `/dashboard/orders` with receipt download.
- Admin: `/plans`, `/orders`, `/subscriptions` (manual grant/extend), `/refunds`, revenue stats.
- Everything must work in Razorpay **test mode**.

## Phase 7: Referrals, affiliates and points

**Tables:** `referrals` (referrer_id, referee_id unique, code_used, status pending | qualified | rewarded | rejected, qualified_order_id, reward_points, hold_until, flags jsonb), `affiliates` (name, code unique, referee_discount_percent, is_active — admin-created promo codes for YouTubers/coaching; no commission or payouts), `point_transactions` (user_id, points ±, type earn | redeem | expire | admin_adjust | refund, source referral | test | streak | admin | profile, reference_id, expires_at), `settings` (key/value: point_value_paise, max_redeem_percent, points_expiry_days, referral_reward_points, referee_discount_percent, referral_hold_days).

- Share link `/r/[code]` sets a 30-day cookie; code applied at signup (email and Google).
- Referee gets a first-purchase discount. Referrer earns points **only when the referee's first order is paid** (listen to `order.paid`), held until the refund window passes, then credited.
- Fraud rules: no self-referral, one referrer per user, code locked after signup, flag multiple signups from the same IP/device for admin review.
- Points: earn, redeem at checkout (capped by `max_redeem_percent`, conversion rate stored on the order), FIFO expiry via a nightly job, refund returns used points and claws back referral points from that order. Points can never be withdrawn as cash.
- Web: `/r/[code]` landing, `/dashboard/refer` (code, link, WhatsApp share, stats), `/dashboard/points` (balance, history, expiring soon), points toggle at checkout, points badge in header.
- Admin: `/referrals` (approve/reject flagged), `/affiliates`, `/points` (manual adjust with reason, audited), `/settings/referral-points`.

## Phase 8: Public profiles and leaderboards

**Tables:** `leaderboard_entries` (exam_id, period weekly | monthly | all_time, period_start, user_id, score, rank, computed_at), `user_stats` (user_id, exam_id, tests_taken, avg_score, accuracy, best_rank, current_streak).

- Public API returning only whitelisted fields (separate DTO; never email, phone, public_id, payments or points). Rate-limited.
- Scheduled job (every 15–30 min) recomputing leaderboards and user stats; design so it can later move to Redis sorted sets.
- Respect privacy settings (private profile, hide scores, hide district, anonymous on leaderboard).
- Web: `/u/[username]` (ISR, stats, recent ranked tests, rank per exam, share button, dynamic OG image via `next/og`, `noindex` by default), `/leaderboard/[examSlug]` (indexable), "My rank" widget on the dashboard.
- Admin: hide a profile, change a username, manage reserved usernames.

## Phase 9: Marketing site and SEO

- Pages: home, about, exams list, `/exams/[slug]` (syllabus, pattern, free tests), pricing, contact (form → email), blog (optional), and the legal pages required by payment gateways: privacy policy, refund policy, terms, contact.
- SSG/ISR, `generateMetadata` on every page, `sitemap.ts` (including both locales), `robots.ts`, Open Graph, JSON-LD (Organization, Course, FAQ, Breadcrumb), canonical + hreflang.
- Lighthouse: aim for 90+ on performance, SEO and accessibility on key pages.

## Phase 10: PWA, push notifications and QR login

- PWA for `apps/web` with Serwist: manifest, icons, offline fallback page, install prompt.
- Self-hosted **Web Push** (VAPID keys, `web-push` library, no third-party service): `push_subscriptions` table, user notification preferences, admin screen to send notifications (all users / per exam), reminders via scheduled jobs (test schedules, plan expiry, points expiry).
- WhatsApp-Web-style **QR login**: desktop shows a short-lived QR (session ID, ~60s, auto-refresh); a logged-in user scans from the PWA and approves; the desktop is notified over WebSocket (NestJS gateway + Socket.IO) and receives its own session. Rate-limited, single-use, shows device info before approval.

## Phase 11: Production deployment

- Multi-stage Dockerfiles for api, web, admin; `docker-compose.prod.yml`.
- `cloudflared` container with tunnel config for the three subdomains.
- `prisma migrate deploy` runs automatically on deploy before the API starts; healthchecks and restart policies.
- Automated nightly PostgreSQL and MinIO backups with retention, and a tested restore script.
- Security headers, CORS locked to my domains, production cookie settings, log rotation.
- `docs/DEPLOYMENT.md` with step-by-step instructions for my Mac mini.

---

Start with **Phase 0**. Show me your checklist first, then build it.
