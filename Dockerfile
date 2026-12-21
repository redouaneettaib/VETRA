# syntax=docker/dockerfile:1

# Pin exact Node LTS release; override with @sha256:<digest> from your registry in CI/production:
#   docker build --build-arg NODE_IMAGE=node:22.14.0-bookworm-slim@sha256:<digest> .
ARG NODE_IMAGE=node:22.14.0-bookworm-slim

FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates fontconfig fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

# Stage 1: Full locked dependency tree for building & Prisma generation
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Stage 2: Production-only dependency tree (no vitest, typescript, tsx, etc.)
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Stage 3: Build Next.js bundle & generate Prisma client
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json next.config.mjs tsconfig.json tailwind.config.js postcss.config.js ./
COPY prisma ./prisma
COPY public ./public
COPY src ./src
COPY scripts/sync-schema-safe.mjs ./scripts/sync-schema-safe.mjs
COPY scripts/reset-production-db.mjs ./scripts/reset-production-db.mjs
COPY deploy/docker-entrypoint.sh ./deploy/docker-entrypoint.sh
RUN npx prisma generate && npm run build

# Stage 4: Minimal hardened production runtime (no src/, no tests/, no dev/seed scripts, no devDependencies)
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/package-lock.json ./package-lock.json
COPY --from=builder --chown=node:node /app/next.config.mjs ./next.config.mjs
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
# Include generated Prisma client from builder (prisma CLI & its deps come from prod-deps)
COPY --from=builder --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=builder --chown=node:node /app/prisma/migrations ./prisma/migrations
COPY --from=builder --chown=node:node /app/scripts/sync-schema-safe.mjs ./scripts/sync-schema-safe.mjs
COPY --from=builder --chown=node:node /app/scripts/reset-production-db.mjs ./scripts/reset-production-db.mjs
COPY --from=builder --chown=node:node /app/deploy/docker-entrypoint.sh ./deploy/docker-entrypoint.sh

RUN chmod +x /app/deploy/docker-entrypoint.sh

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["/app/deploy/docker-entrypoint.sh"]
CMD ["npm", "run", "start"]
