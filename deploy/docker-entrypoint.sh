#!/usr/bin/env bash
set -euo pipefail

# Never use `prisma db push` in production; apply versioned SQL migrations only.
if [ -n "${DATABASE_URL:-}" ] && [ "${AUTO_DB_MIGRATE:-true}" = "true" ]; then
  if [ -f /app/scripts/sync-schema-safe.mjs ]; then
    node /app/scripts/sync-schema-safe.mjs
  fi
  echo "[vetra] Applying versioned Prisma migrations (prisma migrate deploy)..."
  /app/node_modules/.bin/prisma migrate deploy
fi

if [ -n "${DATABASE_URL:-}" ] && [ "${AUTO_SEED_ADMIN:-false}" = "true" ]; then
  if [ -n "${SEED_ADMIN_PASSWORD:-}" ]; then
    echo "[vetra] Ensuring initial 12 regions, 12 divisions, and national admin exist..."
    npm run db:seed
  else
    echo "[vetra] AUTO_SEED_ADMIN=true skipped: SEED_ADMIN_PASSWORD is not set."
  fi
fi

exec "$@"
