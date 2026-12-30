# RADAR web (Next.js standalone). Build context: repository root.
#   docker build -f apps/web/Dockerfile -t radar-web .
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
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @radar/contracts build && pnpm --filter @radar/web build

FROM node:22-alpine
RUN addgroup -S radar && adduser -S radar -G radar
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=radar:radar /repo/apps/web/.next/standalone ./
COPY --from=build --chown=radar:radar /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=radar:radar /repo/apps/web/public/export-kit ./apps/web/public/export-kit
USER radar
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/login >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]
