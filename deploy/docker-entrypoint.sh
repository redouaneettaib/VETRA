#!/usr/bin/env bash
set -euo pipefail

if [ -n "${DATABASE_URL:-}" ] && [ "${AUTO_DB_PUSH:-true}" = "true" ]; then
  echo "[vetra] Synchronizing Prisma schema with PostgreSQL..."
  node /app/scripts/sync-schema-safe.mjs
  /app/node_modules/.bin/prisma db push --skip-generate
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
