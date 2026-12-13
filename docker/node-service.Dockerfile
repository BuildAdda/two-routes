# Builds apps/api or apps/worker from the monorepo.
#   docker build -f docker/node-service.Dockerfile --build-arg APP=api -t tworoutes-api .
ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# 1) Keep only the files this app needs (better layer caching).
FROM base AS pruner
ARG APP
RUN npm install -g turbo@2.5.4
COPY . .
RUN turbo prune @tworoutes/${APP} --docker

# 2) Install deps from lockfile, then build.
FROM base AS builder
ARG APP
COPY --from=pruner /app/out/json/ .
RUN npm ci --no-audit --no-fund
COPY --from=pruner /app/out/full/ .
RUN npx turbo run build --filter=@tworoutes/${APP} && npm prune --omit=dev --no-audit --no-fund

# 3) Small runtime image, non-root user.
FROM base AS runner
ARG APP
ENV NODE_ENV=production \
    STORAGE_DIR=/app/storage \
    APP_DIR=/app/apps/${APP}
RUN addgroup -S app && adduser -S app -G app && mkdir -p /app/storage && chown app:app /app/storage
COPY --from=builder --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/apps/${APP}/package.json ./apps/${APP}/package.json
COPY --from=builder --chown=app:app /app/apps/${APP}/dist ./apps/${APP}/dist
USER app
WORKDIR /app/apps/${APP}
CMD ["node", "dist/index.js"]
