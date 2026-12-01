# Progress

## Next: Phase 4 (admin access control and admin panel)

Roles/permissions/admin profiles/invites/audit log tables, `@RequirePermissions()` + exam scopes, invite → set password → mandatory TOTP 2FA, admin login, audit interceptor; admin app with login/2FA, permission-aware sidebar, admins, roles, users, activity log.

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
