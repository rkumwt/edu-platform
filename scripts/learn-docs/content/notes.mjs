// Hand-written explanations for the build guide (docs/learn).
// PHASES: keyed by phase number. COMMITS: keyed by 7-char commit hash.
//   why       what the commit does and why it is built this way (markdown)
//   concepts  things worth reading up on to understand the commit
//   files     notes for central files (path as it was in that commit)

export const PHASES = {
  0: {
    title: "Monorepo and infrastructure",
    summary:
      "Turborepo + pnpm workspace, shared config, UI and types packages, empty NestJS and Next.js apps, local storage adapter, dev Docker services.",
    intro:
      "The skeleton everything else hangs on. One repository holds three apps (`web`, `admin`, `api`) and three shared packages (`ui`, `types`, `config`). **Turborepo** runs tasks across them in dependency order and caches results; **pnpm workspaces** link the packages together without publishing them. By the end of this phase every app builds, lints, type-checks and tests, and `docker compose up -d` gives you Postgres, Redis and Mailpit.",
  },
  1: {
    title: "API foundation",
    summary:
      "Validated config, Prisma 7, response envelopes and errors, logging, Redis + BullMQ, queued mail, seeders, CLI, e2e test database.",
    intro:
      "Cross-cutting plumbing for the API before any feature: every env var validated at boot, the database layer (Prisma 7 with a multi-file schema), one response/error format, request ids and structured logs, a queue for background work, mail through that queue, a seed system and a maintenance CLI. Each later feature module just plugs into these.",
  },
  2: {
    title: "Users, profiles and authentication",
    summary:
      "User/auth/exam tables, register/login/verify/reset, JWT + rotating refresh tokens, sessions, Google OAuth, profiles and avatars.",
    intro:
      "Students can sign up, verify their email, sign in (password or Google), manage sessions and fill their profile. The security core: short-lived access JWTs plus opaque, rotating refresh tokens stored hashed in the database, all in httpOnly cookies; every request re-checks the session so logout and blocking are immediate. Everything is **deny by default**: routes are private unless marked `@Public()`.",
  },
  3: {
    title: "Web app foundation",
    summary:
      "next-intl (English/Hindi), API clients with silent refresh, proxy redirects, auth pages, onboarding, dashboard, profile and settings.",
    intro:
      "The student-facing Next.js app gets its bones: locale-prefixed routing (`/en`, `/hi`), a browser API client that refreshes the session silently, a server API client for Server Components, an edge `proxy.ts` that redirects before rendering, and all the auth and account pages built on the shared Zod schemas.",
  },
  4: {
    title: "Admin access control and admin panel",
    summary:
      "Roles, permissions, exam scopes, audit log, admin sign-in with TOTP 2FA and invites, admin panel app.",
    intro:
      "A separate world for staff: admin sessions use a different token audience and cookies, sign-in always needs a TOTP code, admins join by invite only, and every action is permission-checked and audited. Permissions are defined once in `@repo/types` and seeded into roles; exam scopes limit what an admin can touch.",
  },
  5: {
    title: "Content and tests",
    summary:
      "Subjects/topics, notes, PDFs, question bank with import, review workflow, mock tests with server-timed attempts, scoring and ranks.",
    intro:
      "The core product. Admins write content that moves through `draft → in_review → published`; students read notes, open PDFs and take timed mock tests with negative marking. The server owns the clock and the answer key, scores in integer hundredths, and ranks attempts with SQL window functions.",
  },
  6: {
    title: "Plans, payments and subscriptions",
    summary:
      "Plans, orders, Razorpay + mock gateway, verify and webhook paths, receipts, subscriptions unlocking premium content, refunds.",
    intro:
      "Money flows in. Prices always come from the database, a payment completes only after the signature **and** a server-to-server check, and both the browser path and the webhook path call one idempotent `fulfil` that row-locks the order. Paid content unlocks through `SubscriptionService`.",
  },
  7: {
    title: "Referrals, affiliates and points",
    summary:
      "Referral codes with fraud flags, affiliate codes, first-purchase discounts, a points ledger with FIFO expiry, points at checkout.",
    intro:
      "Growth features built like accounting: points live in an append-only ledger of lots, spent soonest-expiry-first, with every write per user serialised by a Postgres advisory lock. Referral rewards are held, released by a job, and clawed back on refund.",
  },
  8: {
    title: "Public profiles and leaderboards",
    summary:
      "Weekly/monthly/all-time leaderboards rebuilt by a job, user stats, public profile pages with privacy modes, moderation.",
    intro:
      "Leaderboards are computed, not queried live: a BullMQ job rebuilds every board in one SQL statement per board using `RANK() OVER`. Public endpoints return whitelisted DTOs only, and privacy settings decide what a profile shows.",
  },
  9: {
    title: "Marketing site and SEO",
    summary:
      "Home, exam, about, contact and legal pages, sitemap, robots, Open Graph, JSON-LD, admin editor for exam pages.",
    intro:
      "Everything a search engine or first-time visitor sees: content-rich public pages cached with ISR, structured data, sitemap and robots rules, plus an admin editor so exam pages can change without a deploy.",
  },
  10: {
    title: "PWA, push notifications and QR login",
    summary:
      "Installable PWA with offline page, self-hosted Web Push with reminders and broadcasts, QR code login over Socket.IO.",
    intro:
      "The web app becomes installable and can reach students outside the browser tab. Push is self-hosted (VAPID keys, no third-party service). QR login lets a signed-in phone approve a desktop sign-in over a WebSocket, with single-use codes.",
  },
  11: {
    title: "Production deployment",
    summary:
      "Security headers, strict production config, Docker images, production compose, Cloudflare Tunnel, backups with tested restore.",
    intro:
      "From laptop to a Mac mini on the internet: multi-stage Docker images, one compose file that runs everything (migrations first), a Cloudflare Tunnel instead of open ports, nightly backups that are test-restored automatically, and production-only safety checks.",
  },
  12: {
    title: "Modules folder refactor",
    summary:
      "Feature modules moved into apps/api/src/modules; shared infrastructure stays at the top of src.",
    intro:
      "A pure move: no behaviour changes. Feature folders (things users or admins call) now live under `src/modules/`, while infrastructure (config, common, prisma, redis, mail, storage, seed, cli) stays at the top of `src/`. Every relative import was rewritten by a script and the whole test suite was re-run.",
  },
  13: {
    title: "Learning guide (these docs)",
    summary:
      "A generator that turns the git history into this guide: phases, commits, file trees, diffs, setup and exercises.",
    intro:
      "The guide you are reading is generated, not written page by page. `scripts/learn-docs/build.mjs` walks the merge commits on `main`, runs `git show` for every commit and turns the result into static HTML. Hand-written notes (why, concepts, exercises) live next to it in `content/`. The generated `docs/learn/` folder itself is not shown as a diff.",
  },
  14: {
    title: "Folder trees and file views in the guide",
    summary:
      "Folder tree per phase and per commit, side-by-side diffs, full-file view and copy buttons.",
    intro:
      "Diffs are now generated with full context (`git show -U100000`), so each diff contains the whole file and the page can rebuild both versions in the browser: unified diff with folded unchanged lines, side by side, full file, and copy buttons for the new and previous version. File lists can be shown as a folder tree, and each phase opens with a tree of every file it touched.",
  },
};

export const COMMITS = {
  // ---------------- Phase 0 ----------------
  "8d55566": {
    why: "The repository starts with the build brief (`PROMPT.md`), an `.editorconfig` so every editor uses the same indentation and line endings, and a `.gitignore` for build output, dependencies and env files.",
  },
  "82d9fc8": {
    why: "Creates the monorepo shell. `pnpm-workspace.yaml` declares `apps/*` and `packages/*` as workspace packages; `turbo.json` defines the `build`, `dev`, `lint`, `typecheck` and `test` tasks and that each depends on its dependencies' `build` (`^build`). `packages/config` holds the shared TypeScript presets (base, Nest, Next, library), ESLint 9 flat configs and Prettier, so each app's own config is a few lines that extend these.",
    concepts: [
      "pnpm workspaces and the `workspace:*` protocol",
      'Turborepo task graph: `dependsOn: ["^build"]`, outputs and caching',
      "TypeScript `extends` presets; ESLint 9 flat config",
      "`.nvmrc` + `engines` + `engine-strict` to pin Node and the package manager",
    ],
    files: {
      "turbo.json":
        "The task graph. `^build` means: build my workspace dependencies first (e.g. `@repo/types` before `api`).",
      "packages/config/tsconfig/base.json": "Strict compiler options every package inherits.",
    },
  },
  "948d505": {
    why: "`@repo/types` is where the API and both Next apps share **Zod schemas**: one schema validates a request in the API and the same schema validates the form in the browser, and `z.infer` gives both the same TypeScript type. It is compiled to ESM in `dist/` so Node (the API) can import it directly.",
    concepts: ["Zod 4 schemas and `z.infer`", "Package `exports` field and ESM output"],
  },
  "0a645d0": {
    why: "`@repo/ui` holds shadcn/ui components and the Tailwind v4 theme (CSS variables for colours, radius, etc.) used by both Next apps. It is consumed as TypeScript source (no build step); each Next app lists it in `transpilePackages`.",
    concepts: [
      "shadcn/ui (copy-in components built on Radix)",
      "Tailwind v4 `@theme` and CSS variables",
      "`cn()` = clsx + tailwind-merge",
    ],
  },
  "8ff4164": {
    why: "The NestJS 12 API in ESM mode. `main.ts` creates the app, `app.setup.ts` applies the global prefix (`/api`) and URI versioning (`/v1`) and CORS with credentials, so tests and production share the exact same setup. A first `health` module proves the wiring, with a unit test and an e2e test (Vitest + Supertest).",
    concepts: [
      "NestJS modules, controllers, providers and dependency injection",
      "Global prefix + URI versioning",
      "Vitest for unit tests; Supertest for HTTP e2e",
    ],
    files: {
      "apps/api/src/app.setup.ts":
        "Everything applied to the Nest app object lives here (not in `main.ts`) so e2e tests can call the same function.",
    },
  },
  "059805e": {
    why: "Placeholder Next.js 16 apps for the student site (`web`, port 3000) and the admin panel (`admin`, port 3001), both using `@repo/ui`. The admin app is never indexed: `X-Robots-Tag: noindex`, robots metadata and a disallow-all `robots.txt`.",
    concepts: [
      "Next.js App Router: `app/layout.tsx`, `app/page.tsx`",
      "`robots.ts` metadata route",
    ],
  },
  d3b7459: {
    why: "File storage behind an interface. Feature code injects `STORAGE_ADAPTER` and calls `put/get/delete/getSignedUrl`; `STORAGE_DRIVER` decides whether that is the local disk (dev, and the Mac mini) or S3. Local files get HMAC-signed, expiring links served by `files.controller.ts`; keys are validated so `../` can never escape the storage folder.",
    concepts: [
      "Ports and adapters (interface + injection token)",
      "HMAC-signed URLs with expiry",
      "Path-traversal protection",
      "AWS SDK v3 presigned URLs",
    ],
    files: {
      "apps/api/src/storage/storage.types.ts":
        "The `StorageAdapter` interface and the `STORAGE_ADAPTER` injection token: the only thing feature code depends on.",
      "apps/api/src/storage/adapters/local-disk.adapter.ts":
        "Writes atomically (temp file + rename) and keeps the content type in a sidecar file.",
    },
  },
  f80a93d: {
    why: "Developer infrastructure: `docker-compose.yml` runs Postgres 17, Redis 7 (with AOF persistence so queued jobs survive restarts) and Mailpit (catches every email locally, UI on port 8025). Env examples, the README and `docs/PROGRESS.md` document how to run it.",
    concepts: [
      "Docker Compose services, volumes and healthchecks",
      "Mailpit as a local SMTP catcher",
    ],
  },

  // ---------------- Phase 1 ----------------
  a3d7733: {
    why: "Shared response shapes: success is `{ data }` (or `{ data, meta }` for lists), failure is `{ error: { code, message, details } }`. Error codes and the pagination query schema live in `@repo/types` so the browser can switch on the same codes the API sends.",
  },
  "70f708a": {
    why: 'One Zod schema (`env.schema.ts`) describes every environment variable: type, default, and cross-field rules (`superRefine`). `ConfigModule.forRoot({ validate })` runs it at boot, so a typo stops the API with a list of every problem instead of failing later. `AppConfigService.get("KEY")` is typed from the schema. Storage moves onto it.',
    concepts: [
      "Fail-fast configuration",
      "Zod `superRefine` for cross-field rules",
      "Typed config access",
    ],
    files: {
      "apps/api/src/config/env.schema.ts":
        "Single source of truth for env vars. Blank `KEY=` lines are treated as unset by `validateEnv`.",
    },
  },
  f3a483d: {
    why: "Prisma 7 with a **multi-file schema** (`prisma/schema/*.prisma`, one file per domain) and the `pg` driver adapter. The client is generated into `src/generated/prisma` as ESM TypeScript. `PrismaService` exposes two clients: `prisma.db` filters soft-deleted rows automatically (a client extension), `prisma` is the raw one for transactions and admin views. The first migration creates `seed_runs`.",
    concepts: [
      "`prisma migrate dev --create-only` → review SQL → `migrate dev`; never `db push`",
      "Prisma client extensions (`$extends`) for soft delete",
      "Driver adapters (`@prisma/adapter-pg`)",
      "UUID v7 primary keys",
    ],
    files: {
      "apps/api/prisma.config.ts":
        "Points Prisma at the schema folder and migrations; loads `.env` itself because Prisma 7's CLI no longer does.",
      "apps/api/src/prisma/prisma.service.ts":
        "Connects on module init, disconnects on shutdown; `db` = soft-delete-aware client.",
    },
  },
  "0342b24": {
    why: "The common layer every endpoint relies on: `AllExceptionsFilter` turns any error into the error envelope (Prisma P2002 → 409, P2025 → 404, 500s hide details), `ZodValidationPipe` + `createZodDto()` validate bodies with the shared schemas, a response interceptor wraps results in `{ data }`, request ids are generated or reused and logged, pino logs JSON in production, the throttler limits requests per IP, and Swagger runs outside production.",
    concepts: [
      "Nest pipes, filters and interceptors (request lifecycle)",
      "Structured logging with pino",
      "Rate limiting with @nestjs/throttler",
      "Correlation / request ids",
    ],
  },
  "0ce8a26": {
    why: "A global ioredis client and BullMQ queues (prefix `edu`, 5 attempts with exponential backoff). Mail is the first queue user: `MailService.enqueue()` adds a job, `MailProcessor` sends it with Nodemailer. A slow or down SMTP server never slows an HTTP request, and failed sends are retried.",
    concepts: [
      "Background jobs with BullMQ (queue, worker/processor, retries)",
      "Why email goes through a queue",
    ],
  },
  "624c929": {
    why: "`GET /api/v1/health` now pings Postgres and Redis with a timeout and answers 503 if either is down. Docker healthchecks and uptime monitors use the status code.",
  },
  aa90ae5: {
    why: "Seeders are small objects in an ordered list; each must be idempotent (safe to run again), and `once: true` ones are skipped after their first recorded run in `seed_runs`. `cli.ts` boots the Nest app **without HTTP** (`createApplicationContext`) to run commands like `seed`, `mail:test`, `storage:test`, so the CLI uses exactly the same services as the server.",
    concepts: ["Idempotent seeding", "Nest application context (DI without an HTTP server)"],
  },
  "2e594a7": {
    why: "End-to-end tests run the real app against a separate database (`edu_test`) and Redis DB 1. `global-setup.ts` creates the database if needed and runs `prisma migrate deploy`, exactly like production. Each test file truncates the tables it uses.",
    concepts: ["Test isolation with a dedicated database", "Vitest `globalSetup`"],
  },
  "6ef52f3": { why: "Documents phase 1 in the README and PROGRESS file." },

  // ---------------- Phase 2 ----------------
  "4193d56": {
    why: "Shared Zod schemas for everything auth and profile: email, password rules, registration, login, profile fields, onboarding, usernames, and the list of Rajasthan districts. The API validates with them; the web forms reuse them.",
  },
  "91c2cb4": {
    why: "The user, auth and exam tables. `users.public_id` (`RPX-100001`, …) comes from a **hand-written migration** that creates a Postgres sequence, because Prisma can't express it. Refresh tokens store only a SHA-256 hash, plus `family_id` / `rotated_at` to detect reuse. `User` is registered for soft delete.",
    concepts: [
      "Hand-written SQL in a Prisma migration (`--create-only`)",
      "Postgres sequences as column defaults",
      "Why tokens are stored hashed",
    ],
    files: {
      "apps/api/prisma/schema/user.prisma":
        "Users, profiles, target exams and reserved usernames. Table/column names are snake_case via `@@map`/`@map`.",
    },
  },
  e301e81: {
    why: "Avatars must be visible without signing in, so the adapter gains `getPublicUrl()` for keys under `public/`: an unsigned `/files/public/...` URL locally, a bucket/CDN URL on S3.",
  },
  f33845d: {
    why: "Config for auth: JWT secret and lifetimes, cookie domain and `secure` flag, Google OAuth credentials (all three or none), `WEB_URL` for email links and `TRUST_PROXY` so `req.ip` is the real visitor behind a proxy.",
  },
  ed1deca: {
    why: "The authentication module. Passwords are hashed with argon2. Login returns a 15-minute access JWT and a 30-day opaque refresh token, both in httpOnly SameSite=Lax cookies (refresh cookie limited to `/api/v1/auth`). A refresh-token **family** is one session: each refresh rotates the token, and replaying an old one revokes the whole session. Google sign-in uses Passport with a signed `state` (CSRF protection and the redirect path).",
    concepts: [
      "Access token + refresh token rotation and reuse detection",
      "httpOnly / Secure / SameSite cookies",
      "argon2 password hashing; constant-time login for unknown emails",
      "OAuth 2.0 authorization-code flow and the `state` parameter",
      "Passport strategies in Nest",
    ],
    files: {
      "apps/api/src/auth/session.service.ts":
        "Creates, rotates, lists and revokes sessions (refresh-token families). The heart of the security model.",
      "apps/api/src/auth/jwt-auth.guard.ts":
        "Global guard: every route needs a valid access token unless decorated `@Public()`.",
      "apps/api/src/auth/auth.service.ts":
        "Register, login, verify email, forgot/reset/change/set password, Google sign-in decisions.",
    },
  },
  "18adb4b": {
    why: "Profile APIs under `/me`: read and edit the profile, onboarding (target exams, language, district), username availability, avatar upload (re-encoded with sharp to a 256 px WebP, which also strips EXIF/GPS) and account deletion (soft delete). `GET /exams` lists active exams.",
    concepts: ["File uploads with Multer", "Re-encoding images to strip metadata", "Soft delete"],
  },
  "32c9041": {
    why: "Initial data: the three exams (RPSC Programmer, RPSC ACP, DoIT Informatics Assistant) and a list of reserved usernames (route names, staff-looking names).",
  },
  "1f9d25f": {
    why: "Wires auth into the app: `JwtAuthGuard` becomes a global guard (deny by default), `/health` is marked `@Public()`, `cookie-parser` is installed and `x-powered-by` is turned off.",
  },
  "869c3ea": {
    why: "E2E tests for the full flows (register → verify via Mailpit → login → refresh → logout, refresh reuse, sessions, password reset, Google). Google is faked by registering a test Passport strategy under the same name, so no network call is made.",
  },
  "74187b4": { why: "Documents phase 2." },

  // ---------------- Phase 3 ----------------
  "5ad15a9": {
    why: 'The refresh cookie is path-scoped to `/api/v1/auth`, so the Next.js proxy can\'t see it. A harmless `has_session` hint cookie (path `/`, not a credential) tells the proxy "try a silent refresh" instead of "go to login".',
  },
  d567245: {
    why: "Adds the shadcn components the auth and dashboard pages need (inputs, selects, dropdowns, dialogs, toasts, sheets…) to `@repo/ui`.",
  },
  "1d2a571": {
    why: "next-intl with always-prefixed locales (`/en/...`, `/hi/...`): routing config, request config that loads `messages/{locale}.json`, and typed navigation helpers. A unit test keeps the English and Hindi files in sync key-for-key.",
    concepts: ["next-intl routing, `getTranslations` / `useTranslations`", "hreflang alternates"],
  },
  "3c4f6b6": {
    why: "How the web app talks to the API. `lib/api/client.ts` (browser) sends cookies, and on a 401 runs **one shared** refresh request for all waiting calls, then retries once. `lib/api/server.ts` (Server Components) forwards the visitor's cookies. `proxy.ts` (Next 16's middleware) handles locale routing and redirects protected pages before they render, using rules in `route-access.ts`.",
    concepts: [
      "Next.js proxy (middleware)",
      "Silent token refresh and request de-duplication",
      "Server Components fetching with forwarded cookies",
    ],
    files: {
      "apps/web/lib/api/client.ts":
        "Browser fetch wrapper with the shared refresh promise; the trickiest file of the phase.",
      "apps/web/lib/route-access.ts":
        "Pure function deciding allow / redirect-to-login / redirect-to-refresh, so it can be unit tested.",
    },
  },
  "8fbd904": {
    why: "The `[locale]` layout (fonts, `lang` attribute, providers for React Query, translations and toasts) and a home placeholder.",
  },
  "5892da5": {
    why: "Auth pages built with react-hook-form + the shared Zod schemas: register, login (with `?next=`), forgot and reset password, verify email, and `/refresh` (performs the silent refresh, then continues). API field errors are mapped back onto the inputs.",
    concepts: ["react-hook-form with `zodResolver`", "Mapping server validation errors to fields"],
  },
  "59f0bdb": {
    why: "Signed-in area: onboarding (target exams, language switches the UI locale), dashboard shell (sidebar, mobile sheet, user menu), dashboard, profile (avatar, live username check) and settings (password, Google link, active sessions with revoke, privacy).",
  },
  "371d499": {
    why: "Unit tests (route decisions, refresh logic, translation parity) and Playwright e2e for sign-up → onboarding → email verification → profile → sign out/in, and password reset.",
  },
  "9869ee8": { why: "Documents phase 3." },

  // ---------------- Phase 4 ----------------
  "2112bb7": {
    why: "Permission keys (e.g. `content.publish`, `orders.read`) and the five system roles are defined **once** in `@repo/types/permissions.ts`. The API checks them, the seeder writes them to the database, and the admin panel shows or hides menu items with them.",
  },
  "6e893ba": {
    why: "Sessions get an `audience` (`user` or `admin`). A student token can never call admin APIs and vice versa, even though both live in the same tables.",
  },
  "487c923": {
    why: "Admin tables: roles, permissions, role_permissions, admin_profiles (role, status, encrypted TOTP secret, last used TOTP step), admin_exam_scopes (none = all exams), admin_invites (hashed token, 48 h) and audit_logs (before/after JSON, IP, user agent, request id).",
    concepts: ["Role-based access control (RBAC)", "Audit logging"],
  },
  ab6465a: {
    why: "Config for the admin panel URL (invite links), the AES key that encrypts TOTP secrets and the issuer name shown in authenticator apps.",
  },
  "854bdc2": {
    why: "The admin access layer. `@AdminController()` applies the admin JWT guard and audit interceptor; `@RequirePermissions()` + `PermissionsGuard` check the role's permissions, loaded fresh on every request so role changes apply instantly. Exam-scope helpers restrict queries. `AuditInterceptor` records every successful write with before/after and redacts credentials.",
    concepts: [
      "Custom decorators composing guards (`applyDecorators`)",
      "Interceptors for cross-cutting audit",
    ],
    files: {
      "apps/api/src/admin/audit/audit.interceptor.ts":
        "Runs after a successful admin write and stores who did what, with before/after data set by the handler (`setAudit`).",
    },
  },
  "92721e9": {
    why: "Admin sign-in is two steps: password → short-lived challenge token → TOTP code → session. Admins join by invite (48 h, single use), set a password, enrol 2FA (QR rendered by the server) and are signed in. TOTP codes are single-use (the last step is stored and updated atomically). Secrets are AES-256-GCM encrypted.",
    concepts: [
      "TOTP (RFC 6238) and replay protection",
      "AES-256-GCM authenticated encryption",
      "Invite tokens stored hashed",
    ],
  },
  "2b30b90": {
    why: "Admin APIs: admins (invite, change role/scopes, deactivate), roles (CRUD + permission catalogue), users (search, edit, block → sessions revoked) and the activity log. Privilege rules: you can't grant what you don't have, edit your own role, act on someone above you, or demote the last Super Admin.",
  },
  "8bcb6cc": {
    why: "The `permissions-and-roles` seeder keeps the database in sync with `@repo/types` on every seed. `cli admin:invite-super you@example.com` bootstraps the first Super Admin (shell access is the authority).",
  },
  "9a8cbd6": {
    why: "E2E tests: bootstrap, TOTP login and replay, audience separation, exam scopes, escalation rules, last Super Admin, invites, student management.",
  },
  "38d2598": { why: "Table, dialog and tabs components for the admin screens." },
  "6dbfafc": {
    why: "The admin Next.js app: login with the TOTP step, invite acceptance, 2FA setup, silent refresh, a sidebar that only shows what your permissions allow, and pages for admins, roles, users, activity log and account security.",
  },
  "075a24f": { why: "Documents phase 4." },

  // ---------------- Phase 5 ----------------
  "86b1736": {
    why: "Schemas for subjects, topics, notes, files, questions, tests, attempts and the workflow states, shared by API and admin.",
  },
  "9ae4b06": {
    why: "The content schema. Test attempts store answers as JSON plus an answer-key snapshot taken at submit time, so later edits to a question don't change old results. A hand-written **partial unique index** (`WHERE status = 'in_progress'`) makes \"one running attempt per test per user\" a database guarantee.",
    concepts: [
      "Partial unique indexes",
      "Snapshotting data that must not change later",
      "Decimal marks stored exactly",
    ],
  },
  "7fa4e13": {
    why: "Pure, unit-tested rules: which workflow transitions are allowed for which permission, an `sanitize-html` allow-list for notes written in the rich-text editor, and scoring in integer hundredths (no floating-point drift with −0.33 marks).",
    concepts: [
      "State machines for workflows",
      "HTML sanitisation (XSS)",
      "Avoiding floating point for money/marks",
    ],
  },
  "648b430": {
    why: "Moves admin guards and audit into `AdminAccessModule` so feature modules (content, payments…) can have admin controllers without importing the whole admin module.",
  },
  "5855c33": {
    why: "Admin content APIs: taxonomy, questions, notes, PDF uploads (size limit and `%PDF-` magic-byte check, private storage key), tests, and CSV/XLSX import that validates the whole file, reports per-row errors and imports all-or-nothing as drafts.",
  },
  "9d1ac16": {
    why: "A stub `SubscriptionService` and `SubscriptionGuard` so paid content can already be locked; phase 6 only replaces `hasActiveSubscription`.",
  },
  "69b9366": {
    why: "Students take tests. The server sets the deadline, autosaves answers, never sends correct answers while a test runs, scores at submit, and a BullMQ **delayed job** finalises abandoned attempts at the deadline. Ranks use `RANK() OVER (PARTITION BY test_id ORDER BY score DESC, time_taken_sec ASC)` over first attempts.",
    concepts: [
      "Server-authoritative timers",
      "Delayed jobs",
      "SQL window functions (`RANK() OVER`)",
    ],
    files: {
      "apps/api/src/content/attempts/attempts.service.ts":
        "Start/resume, autosave, submit, scoring and finalisation of attempts.",
    },
  },
  3657005: {
    why: "Dev-only demo data so the UIs have something to show: 3 subjects, 12 practice questions, a free and a premium test, 3 notes.",
  },
  f4dc777: {
    why: "E2E tests for the workflow, permissions, sanitising, imports, PDF checks, test taking, scoring, ranks, timeouts and concurrency.",
  },
  ba2d45e: {
    why: "Admin content screens: subjects/topics tree, question bank and editor, import with error report, notes editor (Tiptap), PDF upload, test builder, workflow buttons per permission.",
  },
  "0a7b63c": {
    why: "Web-side content types, route rules for the new pages and translation strings.",
  },
  "95f2fdd": {
    why: "Student content pages: exam page (tests, syllabus, notes, PDFs), notes, PDF viewer on a short-lived signed URL, test instructions, the full-screen attempt UI (server-corrected timer, palette, mark for review, autosave with retry, auto-submit) and results with solutions.",
  },
  "60252b2": { why: "Documents phase 5." },

  // ---------------- Phase 6 ----------------
  "0cd1635": {
    why: "Schemas and DTOs for plans, orders, checkout, receipts, subscriptions and refunds. Money is in **paise** (integers).",
  },
  "02139ff": {
    why: "Commerce tables with RESTRICT foreign keys (financial rows are never cascaded away). `payment_events` has a unique gateway event id: the webhook de-duplication. A hand-written sequence produces receipt numbers.",
    concepts: ["Storing money as integers", "Idempotency keys / unique event ids"],
  },
  "87f8476": {
    why: "A `PaymentGateway` interface with Razorpay and Mock implementations. Checkout reads the price from the DB; completion happens either via `POST /orders/:id/verify` (signature check **and** fetching the payment from Razorpay) or via the webhook (signature over the raw body). Both call `fulfil`, which locks the order row (`SELECT … FOR UPDATE`), checks the amount and grants the subscription exactly once. An `order.paid` event sends a PDF receipt.",
    concepts: [
      "HMAC signature verification with timing-safe compare",
      "Row locks and idempotent fulfilment",
      "Webhooks with raw body",
      "Domain events (@nestjs/event-emitter)",
    ],
    files: {
      "apps/api/src/payments/payments.service.ts":
        "Order creation, verify, webhook handling and the idempotent `fulfil`.",
    },
  },
  "31b29b6": {
    why: "Pricing, plan pages, checkout (Razorpay script or the mock dialog), success/failed pages that poll the order, and the orders page with receipts.",
  },
  "99fe376": {
    why: "Admin commerce: plans CRUD, order search and detail with refunds, manual subscription grant/extend/revoke, refunds list, revenue tiles.",
  },
  "797f9ac": { why: "Documents phase 6." },

  // ---------------- Phase 7 ----------------
  "5f9a007": { why: "Schemas for referrals, affiliates, point transactions and settings." },
  8959045: {
    why: "Rewards tables. `point_transactions` is an append-only ledger; CHECK constraints (added by hand to the migration) keep amounts sane. `settings` is a key → JSON table for tunable numbers (points per referral, discount, hold days).",
    concepts: ["Ledger design (append-only, lots)", "CHECK constraints"],
  },
  "34c56ac": {
    why: "Referral codes create pending referrals at signup (with fraud flags that hold, not block). The first paid order qualifies the referral inside the payment transaction; a job pays points after the hold. Points are spent soonest-expiry-first; every write for a user takes a Postgres **advisory lock**, so concurrent spends can't overdraw. Checkout can redeem points, which are reserved and returned on failure, abandonment or refund.",
    concepts: [
      "Postgres advisory locks",
      "FIFO consumption of lots",
      "Compensating actions (return / claw back)",
    ],
    files: {
      "apps/api/src/rewards/points.service.ts":
        "The ledger: credit, spend (FIFO), reverse, expire, balance. All under one advisory lock per user.",
    },
  },
  c84088c: {
    why: "Lets Playwright suites skip rate limits on the dev server with a header that only works when `NODE_ENV=development`.",
  },
  aec79d3: {
    why: "Invite landing page `/r/[code]` (the proxy stores the code in a cookie), refer-a-friend and points pages, points at checkout.",
  },
  "8b239c9": {
    why: "Admin rewards: flagged referrals queue, affiliates, point adjustments, settings. All audited.",
  },
  "16e61ce": { why: "Documents phase 7." },

  // ---------------- Phase 8 ----------------
  "5c1ed2c": {
    why: "Tables for precomputed leaderboard rows and per-user stats, plus moderation fields to hide a profile.",
  },
  "55f3ac7": {
    why: "A job rebuilds every leaderboard every 15 minutes: delete + `INSERT … SELECT … RANK() OVER (…)` per board in one transaction, with IST week/month boundaries. Public endpoints return whitelisted DTOs; privacy settings anonymise rows without shifting ranks.",
    concepts: [
      "Precomputing expensive reads",
      "Time zones (IST) for period boundaries",
      "DTO whitelisting for privacy",
    ],
  },
  "122ea52": {
    why: 'Leaderboard pages with period tabs, public profile pages with a generated Open Graph image, and a "My rank" dashboard card.',
  },
  "8aeeb09": {
    why: "Admin moderation: hide/unhide a profile with a reason, manage reserved usernames, recompute leaderboards now.",
  },
  "5fc50e2": { why: "Documents phase 8." },

  // ---------------- Phase 9 ----------------
  "3a18bdc": {
    why: "Schemas for exam page content (summary, pattern rows, FAQs in both languages) and the contact form.",
  },
  cb9ce68: {
    why: "Exam marketing content columns (JSON, validated on write), the admin endpoint to edit them, a contact endpoint (honeypot + 5/hour per IP, emailed with reply-to) and a starter-content seeder.",
  },
  "4ed843a": {
    why: "Public pages: home, exams, exam detail, about, contact, privacy, terms, refund policy. ISR (cached and revalidated every few minutes), canonical + hreflang + Open Graph metadata, JSON-LD structured data, `sitemap.ts` and `robots.ts` (crawling blocked unless the site URL is https).",
    concepts: [
      "ISR (`export const revalidate`)",
      "SEO metadata and JSON-LD",
      "Sitemaps and robots rules",
    ],
  },
  a5c6fb0: { why: "Admin editor for exam page summary, pattern rows and FAQs in both languages." },
  "2745efd": { why: "Documents phase 9." },

  // ---------------- Phase 10 ----------------
  "0a48015": {
    why: "Schemas for push subscriptions, notification preferences, admin broadcasts and QR login events.",
  },
  "0d7bf3c": {
    why: "Self-hosted Web Push: browsers subscribe with our VAPID public key; `web-push` encrypts and signs each message and the API posts it to the browser vendor's push service (only real push-service hosts are allowed in production). Hourly reminders (test opening, plan ending, points expiring) and admin broadcasts run on a `notifications` queue. QR login: a Socket.IO gateway gives the desktop a 256-bit id; the signed-in phone approves; the desktop exchanges a single-use code for its own session.",
    concepts: [
      "Web Push, VAPID and push subscriptions",
      "WebSockets with Socket.IO in Nest (gateways)",
      "Single-use codes with Redis `SET NX` / `GETDEL`",
    ],
    files: {
      "apps/api/src/qr-login/qr-login.service.ts":
        "The QR state machine in Redis: issue → scanned → approved/rejected → exchanged, each step single-use.",
    },
  },
  "580c61b": {
    why: "PWA with Serwist: manifest and icons, a service worker that never caches signed-in pages or API responses (privacy on shared phones), offline fallback pages, push and notification-click handlers. Notification settings, install prompt, QR login page, approve page and an in-app scanner.",
    concepts: [
      "Service workers and caching strategies",
      "Web app manifest",
      "Notification permission UX",
    ],
  },
  "45b4db8": {
    why: "Admin notifications screen (compose with live reach count, history, run reminders now); admin validation errors now name the field.",
  },
  "4f564ae": { why: "Documents phase 10." },

  // ---------------- Phase 11 ----------------
  "238cfab": {
    why: "Helmet security headers on the API (HSTS in production, CSP with frame-ancestors limited to our sites, nosniff, same-site CORP). In production the config refuses non-https origins, a missing cookie domain and insecure cookies. Demo seeders are skipped in production unless `SEED_DEMO=true`. Blank env vars passed by Docker now read as unset.",
    concepts: ["Security headers (HSTS, CSP, CORP)", "Environment-specific validation"],
  },
  "044e70a": {
    why: 'Next.js `output: "standalone"` (a self-contained server for Docker) with `outputFileTracingRoot` at the monorepo root, plus security headers (no framing, nosniff, referrer and permissions policies, HSTS in production).',
  },
  "12ec4b3": {
    why: "Multi-stage Dockerfiles (`turbo prune` → install → build → slim runtime as the `node` user), `docker-compose.prod.yml` (migrate runs before the API, healthchecks, restart policies, log rotation, no host ports), Cloudflare Tunnel config, nightly backups with automatic test restore, and `scripts/prod.sh`.",
    concepts: [
      "Multi-stage Docker builds",
      "`depends_on: service_completed_successfully`",
      "Cloudflare Tunnel",
      "Backups you have actually restored",
    ],
    files: {
      "docker-compose.prod.yml":
        "The whole production stack. URLs, CORS and cookie domain are derived from `DOMAIN` so they can't drift.",
      "deploy/backup/restore.sh":
        "`--verify` restores into a scratch DB and checks it; without it, replaces live data.",
    },
  },
  "7fe323a": {
    why: "`docs/DEPLOYMENT.md`: step-by-step Mac mini guide, plus README and PROGRESS.",
  },

  // ---------------- Phase 12 ----------------
  "09aba22": {
    why: "Moves the 13 feature folders into `src/modules/` and rewrites every relative import (a script resolved each `./` and `../` path against the old layout and recomputed it for the new one). No logic changes; typecheck, lint, build, 172 unit and 107 e2e tests pass.",
    concepts: [
      "Feature modules vs infrastructure modules",
      "Mechanical refactors verified by tests",
    ],
  },
  // ---------------- Phase 13 ----------------
  "38bf40b": {
    why: "The generator. `phases()` finds each merge commit on `main` and lists the commits of its branch (`git rev-list M^1..M^2`); `commitInfo()` reads each commit's files, line counts and patch; `describe()` explains a file from its own code (doc comment, routes, exports, tests, SQL); the render functions write one HTML page per phase plus setup and exercises pages. Exercise solutions are cut from the current source by symbol name, so they never drift from the real code.",
    concepts: [
      "Scripting git: `rev-list`, `show --numstat`, `--name-status`, `-M` rename detection",
      "Generating static sites from data",
      "Keeping docs next to the code they describe",
    ],
  },
  "1965dc5": {
    why: "The generated output (`docs/learn/`), plus README and PROGRESS entries pointing at it. `docs/learn` is added to `.prettierignore` because it is build output: regenerate it instead of editing it.",
    concepts: ["Committing generated artifacts (and when not to)"],
  },
};
