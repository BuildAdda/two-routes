# Builds apps/web or apps/admin (Next.js standalone output).
#   docker build -f docker/next-app.Dockerfile --build-arg APP=web -t tworoutes-web .
ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS pruner
ARG APP
RUN npm install -g turbo@2.5.4
COPY . .
RUN turbo prune @tworoutes/${APP} --docker

FROM base AS builder
ARG APP
ARG NEXT_PUBLIC_SITE_URL=http://localhost
ARG NEXT_PUBLIC_SOCKET_URL=
# Admin only: public website URL for "Preview on website" links (empty = WEB_URL, else localhost:3000).
ARG NEXT_PUBLIC_WEB_URL=
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_SOCKET_URL=${NEXT_PUBLIC_SOCKET_URL} \
    NEXT_PUBLIC_WEB_URL=${NEXT_PUBLIC_WEB_URL}
COPY --from=pruner /app/out/json/ .
RUN npm ci --no-audit --no-fund
COPY --from=pruner /app/out/full/ .
RUN npx turbo run build --filter=@tworoutes/${APP}

FROM base AS runner
ARG APP
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    APP_DIR=apps/${APP}
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder --chown=app:app /app/apps/${APP}/.next/standalone ./
COPY --from=builder --chown=app:app /app/apps/${APP}/.next/static ./apps/${APP}/.next/static
COPY --from=builder --chown=app:app /app/apps/${APP}/public ./apps/${APP}/public
USER app
EXPOSE 3000
CMD ["sh", "-c", "node ${APP_DIR}/server.js"]
