# RADAR API. Build context: repository root.
#   docker build -f apps/api/Dockerfile -t radar-api .
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY . .
# Avoid the automatic static builder's unrestricted dependency scripts.
# Optional trusted npm mirror; keep the workspace allowlist and frozen lockfile.
ARG NPM_REGISTRY=
RUN if [ -n "$NPM_REGISTRY" ]; then \
      export npm_config_registry="$NPM_REGISTRY" COREPACK_NPM_REGISTRY="$NPM_REGISTRY"; \
    fi; \
    pnpm install --frozen-lockfile --config.dangerously-allow-all-builds=false
# Prisma config requires a URL even for client generation; never use real DB credentials at build time.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build pnpm --filter @radar/db generate \
 && pnpm --filter @radar/contracts build \
 && pnpm --filter @radar/db build \
 && pnpm --filter @radar/api build

FROM node:22-alpine
# pg_dump / pg_restore for backup and recovery (P-67). Gerdoo staging uses PostgreSQL 17.
# Keep the client major aligned with the database server; pg_dump cannot dump newer servers.
ARG PG_CLIENT_MAJOR=17
RUN apk add --no-cache postgresql${PG_CLIENT_MAJOR}-client \
 && corepack enable && addgroup -S radar && adduser -S radar -G radar
WORKDIR /repo
ENV NODE_ENV=production PORT=4000
COPY --from=build --chown=radar:radar /repo /repo
USER radar
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4000/health || exit 1
# Applies pending migrations, optionally seeds test accounts (staging only), then starts.
CMD ["sh", "apps/api/start.sh"]
