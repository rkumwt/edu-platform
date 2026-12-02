# API image. Build from the repo root:
#   docker build -f apps/api/Dockerfile --target runner -t edu-api .
#   docker build -f apps/api/Dockerfile --target migrate -t edu-migrate .
ARG NODE_VERSION=24.20.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true \
    TURBO_TELEMETRY_DISABLED=1 \
    CHECKPOINT_DISABLE=1
# openssl: Prisma's migration engine (used by the migrate target) needs it.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo

# Only the workspace packages the API needs (+ a matching lockfile subset).
FROM base AS pruner
RUN pnpm add -g turbo@2.11.13
COPY . .
RUN turbo prune @repo/api --docker

FROM base AS builder
COPY --from=pruner /repo/out/json/ .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile
COPY --from=pruner /repo/out/full/ .
RUN pnpm turbo run build --filter=@repo/api
# Production node_modules only (dev tools and test deps left behind).
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm --filter @repo/api deploy --prod /out

# One-shot job run before every API start: apply migrations, then the
# idempotent seeders (permissions, roles, exams; demo data is skipped).
FROM builder AS migrate
WORKDIR /repo/apps/api
ENV NODE_ENV=production
USER node
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/cli.js seed"]

FROM node:${NODE_VERSION}-bookworm-slim AS runner
ENV NODE_ENV=production \
    API_PORT=4000 \
    STORAGE_LOCAL_DIR=/app/storage
WORKDIR /app
# Code stays root-owned (read-only for the app); only uploads are writable.
COPY --from=builder /out/node_modules ./node_modules
COPY --from=builder /out/package.json ./package.json
COPY --from=builder /repo/apps/api/dist ./dist
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
EXPOSE 4000
VOLUME ["/app/storage"]
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
