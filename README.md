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

**Migration rules:** one migration per schema change; always review the SQL; never edit an applied migration (add a new one); never use `prisma db push`. The schema is split by domain in `apps/api/prisma/schema/*.prisma`.

Web tests: `pnpm --filter @repo/web test` (unit) and `pnpm --filter @repo/web test:e2e` (Playwright in your installed Google Chrome; starts the API and web dev servers if they aren't running).

API e2e tests (`test:e2e`) need `docker compose up -d`. They use a separate `edu_test` database (created and migrated automatically) and Redis DB 1, so they never touch dev data.

## Admin panel

Bootstrap the first Super Admin (prints and emails a 48-hour invite link):

```bash
pnpm --filter @repo/api db:seed
pnpm --filter @repo/api cli admin:invite-super you@example.com
```

Open the link at http://localhost:3001, set a password, scan the QR code with an authenticator app (Google Authenticator, 1Password, …) and enter the code. Then invite other admins from **Admins**. Every admin sign-in is password + 6-digit code. `TWO_FACTOR_ENCRYPTION_KEY` in `apps/api/.env` encrypts 2FA secrets; back it up.

Admin e2e: `pnpm --filter @repo/admin test:e2e`.

## Google sign-in (optional)

1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → **Web application**.
2. Authorized redirect URI: `http://localhost:4000/api/v1/auth/google/callback` (add the production one later).
3. Put the client id, secret and that redirect URI in `apps/api/.env` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`).
4. Start sign-in by navigating the browser (not fetch) to `http://localhost:4000/api/v1/auth/google?redirect=/en/dashboard&ref=CODE`.

Without these, the Google routes return 503 and everything else works.

## Adding a shadcn/ui component

Run the shadcn CLI inside `packages/ui` so components land in the shared package:

```bash
cd packages/ui && pnpm dlx shadcn@latest add dialog
```

Then import it in an app: `import { Dialog } from "@repo/ui/components/dialog"`. Generated files may use `@/` style imports; change them to relative imports (`../lib/utils`), as in `button.tsx`.
