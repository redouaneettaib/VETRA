#!/usr/bin/env bash
set -euo pipefail

# VETRA — Automated PostgreSQL Backup Script (14-day retention)
# Supports both Docker Compose (--docker) and native PostgreSQL (--native).
# Example cron entry (daily at 02:30):
#   30 2 * * * /opt/vetra/deploy/backup-db.sh --docker /var/backups/vetra

umask 077

MODE="${1:---docker}"
BACKUP_DIR="${2:-/var/backups/vetra}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/vetra_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

if [ -f "$APP_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$APP_DIR/.env"
  set +a
fi

if [ "$MODE" = "--docker" ]; then
  PG_USER="${POSTGRES_USER:-vetra}"
  PG_DB="${POSTGRES_DB:-vetra}"
  (cd "$APP_DIR" && docker compose exec -T postgres pg_dump -U "$PG_USER" "$PG_DB") | gzip -9 > "$OUT_FILE"
elif [ "$MODE" = "--native" ]; then
  if [ -z "${DATABASE_URL:-}" ]; then
    echo "[vetra-backup] DATABASE_URL must be set in $APP_DIR/.env for --native backups." >&2
    exit 1
  fi
  pg_dump "$DATABASE_URL" | gzip -9 > "$OUT_FILE"
else
  echo "Usage: $0 [--docker | --native] [backup_dir]" >&2
  exit 1
fi

find "$BACKUP_DIR" -type f -name 'vetra_*.sql.gz' -mtime "+${RETENTION_DAYS}" -delete
echo "[vetra-backup] Backup saved: $OUT_FILE"
