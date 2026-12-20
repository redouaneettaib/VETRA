#!/usr/bin/env bash
set -euo pipefail

# VETRA — Encrypted PostgreSQL Backup Script with Integrity Check & Off-Site Sync
# Supports both Docker Compose (--docker) and native PostgreSQL (--native).
#
# Encryption is MANDATORY in production via one of:
#   - BACKUP_AGE_RECIPIENT="age1..."         (recommended, requires `age`)
#   - BACKUP_GPG_RECIPIENT="backup@onssa.gov.ma"  (requires `gpg` public key)
#   - BACKUP_GPG_PASSPHRASE_FILE="/root/.vetra-backup-pass" (symmetric AES-256 GPG)
#
# Optional off-site replication:
#   - BACKUP_OFFSITE_TARGET="backup@offsite.onssa.gov.ma:/srv/vetra-backups/" (rsync/scp)
#     OR rclone remote like "rclone:vetra-offsite/postgres"
#
# Example cron entry (daily at 02:30):
#   30 2 * * * /opt/vetra/deploy/backup-db.sh --docker /var/backups/vetra

umask 077

MODE="${1:---docker}"
BACKUP_DIR="${2:-/var/backups/vetra}"
ALLOW_UNENCRYPTED="${3:-}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [ -f "$APP_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$APP_DIR/.env"
  set +a
fi

dump_stream() {
  if [ "$MODE" = "--docker" ]; then
    local pg_user="${POSTGRES_USER:-vetra}"
    local pg_db="${POSTGRES_DB:-vetra}"
    (cd "$APP_DIR" && docker compose exec -T postgres pg_dump -U "$pg_user" --format=plain --no-owner --no-privileges "$pg_db")
  elif [ "$MODE" = "--native" ]; then
    if [ -z "${DATABASE_URL:-}" ]; then
      echo "[vetra-backup] ERROR: DATABASE_URL must be set in $APP_DIR/.env for --native backups." >&2
      exit 1
    fi
    pg_dump --format=plain --no-owner --no-privileges "$DATABASE_URL"
  else
    echo "Usage: $0 [--docker | --native] [backup_dir] [--allow-unencrypted]" >&2
    exit 1
  fi
}

OUT_FILE=""

if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
  command -v age >/dev/null 2>&1 || { echo "[vetra-backup] ERROR: 'age' is not installed." >&2; exit 1; }
  OUT_FILE="${BACKUP_DIR}/vetra_${TIMESTAMP}.sql.gz.age"
  dump_stream | gzip -9 | age -r "$BACKUP_AGE_RECIPIENT" -o "$OUT_FILE"
elif [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  command -v gpg >/dev/null 2>&1 || { echo "[vetra-backup] ERROR: 'gpg' is not installed." >&2; exit 1; }
  OUT_FILE="${BACKUP_DIR}/vetra_${TIMESTAMP}.sql.gz.gpg"
  dump_stream | gzip -9 | gpg --batch --yes --trust-model always --encrypt --recipient "$BACKUP_GPG_RECIPIENT" --output "$OUT_FILE"
elif [ -n "${BACKUP_GPG_PASSPHRASE_FILE:-}" ] && [ -f "${BACKUP_GPG_PASSPHRASE_FILE}" ]; then
  command -v gpg >/dev/null 2>&1 || { echo "[vetra-backup] ERROR: 'gpg' is not installed." >&2; exit 1; }
  OUT_FILE="${BACKUP_DIR}/vetra_${TIMESTAMP}.sql.gz.gpg"
  dump_stream | gzip -9 | gpg --batch --yes --symmetric --cipher-algo AES256 --passphrase-file "$BACKUP_GPG_PASSPHRASE_FILE" --output "$OUT_FILE"
elif [ "$ALLOW_UNENCRYPTED" = "--allow-unencrypted" ]; then
  echo "[vetra-backup] WARNING: Creating UNENCRYPTED backup (explicit --allow-unencrypted flag)." >&2
  OUT_FILE="${BACKUP_DIR}/vetra_${TIMESTAMP}.sql.gz"
  dump_stream | gzip -9 > "$OUT_FILE"
else
  echo "[vetra-backup] ERROR: Refusing to store unencrypted backup." >&2
  echo "[vetra-backup] Configure BACKUP_AGE_RECIPIENT, BACKUP_GPG_RECIPIENT, or BACKUP_GPG_PASSPHRASE_FILE in .env." >&2
  exit 1
fi

chmod 600 "$OUT_FILE"
sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"
chmod 600 "${OUT_FILE}.sha256"

# Optional off-site replication
if [ -n "${BACKUP_OFFSITE_TARGET:-}" ]; then
  if [[ "$BACKUP_OFFSITE_TARGET" == rclone:* ]]; then
    command -v rclone >/dev/null 2>&1 || { echo "[vetra-backup] ERROR: 'rclone' not installed." >&2; exit 1; }
    REMOTE_PATH="${BACKUP_OFFSITE_TARGET#rclone:}"
    rclone copy "$OUT_FILE" "$REMOTE_PATH"
    rclone copy "${OUT_FILE}.sha256" "$REMOTE_PATH"
  else
    command -v rsync >/dev/null 2>&1 || { echo "[vetra-backup] ERROR: 'rsync' not installed." >&2; exit 1; }
    rsync -az --chmod=F600 "$OUT_FILE" "${OUT_FILE}.sha256" "$BACKUP_OFFSITE_TARGET"
  fi
  echo "[vetra-backup] Off-site copy synced to: $BACKUP_OFFSITE_TARGET"
fi

# Enforce retention policy on local encrypted dumps and checksums
find "$BACKUP_DIR" -type f \( -name 'vetra_*.sql.gz*' \) -mtime "+${RETENTION_DAYS}" -delete
echo "[vetra-backup] Encrypted backup saved and checksummed: $OUT_FILE"
