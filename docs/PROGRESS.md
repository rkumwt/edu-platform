# Progress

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
- Prisma's `latest` npm tag is currently an 8.0 RC; Phase 1 will use the latest stable 7.x unless told otherwise.

**Decisions**

- **No MinIO.** Its Docker images can no longer be pulled and the upstream project is archived (Dec 2026). Wherever `PROMPT.md` says "MinIO", read "storage adapter" (local disk now, AWS S3 later).

**Known issues**

- Storage env is validated inside the StorageModule for now; Phase 1 moves it into the global ConfigModule.
- No upload endpoint yet: the first one is avatar upload (Phase 2), with `sharp` → WebP.

## Next: Phase 1 (API foundation)

Config validation, Prisma multi-file schema, common layer (filters, interceptors, request IDs, logging), Redis + BullMQ, Mail module → Mailpit, seed CLI. (Storage module already done.)
