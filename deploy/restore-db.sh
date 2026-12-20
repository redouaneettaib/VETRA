#!/usr/bin/env bash
set -euo pipefail

# VETRA — Verified Encrypted PostgreSQL Restore Script (PRA / PCA)
# Usage:
#   /opt/vetra/deploy/restore-db.sh --docker /var/backups/vetra/vetra_20261220T023000Z.sql.gz.age
#   /opt/vetra/deploy/restore-db.sh --native /var/backups/vetra/vetra_20261220T023000Z.sql.gz.gpg
#
# Required decryption credentials depending on file extension:
#   - .age : BACKUP_AGE_IDENTITY="/root/.vetra-age.key"
#   - .gpg : GPG secret key in keyring OR BACKUP_GPG_PASSPHRASE_FILE="/root/.vetra-backup-pass"

MODE="${1:-}"
BACKUP_FILE="${2:-}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -z "$MODE" ] || [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: $0 [--docker | --native] <path-to-backup-file>" >&2
  exit 1
fi

if [ -f "$APP_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$APP_DIR/.env"
  set +a
fi

# 1. Verify integrity checksum if companion .sha256 exists
if [ -f "${BACKUP_FILE}.sha256" ]; then
  echo "[vetra-restore] Verifying SHA-256 checksum..."
  sha256sum -c "${BACKUP_FILE}.sha256"
else
  echo "[vetra-restore] WARNING: Companion .sha256 file not found; continuing without checksum verification." >&2
fi

# 2. Decrypt & decompress stream
decrypt_stream() {
  case "$BACKUP_FILE" in
    *.sql.gz.age)
      command -v age >/dev/null 2>&1 || { echo "[vetra-restore] ERROR: 'age' is required." >&2; exit 1; }
      if [ -z "${BACKUP_AGE_IDENTITY:-}" ] || [ ! -f "${BACKUP_AGE_IDENTITY}" ]; then
        echo "[vetra-restore] ERROR: Set BACKUP_AGE_IDENTITY to your age private key file." >&2
        exit 1
      fi
      age -d -i "$BACKUP_AGE_IDENTITY" "$BACKUP_FILE" | gunzip -c
      ;;
    *.sql.gz.gpg)
      command -v gpg >/dev/null 2>&1 || { echo "[vetra-restore] ERROR: 'gpg' is required." >&2; exit 1; }
      if [ -n "${BACKUP_GPG_PASSPHRASE_FILE:-}" ] && [ -f "${BACKUP_GPG_PASSPHRASE_FILE}" ]; then
        gpg --batch --yes --decrypt --passphrase-file "$BACKUP_GPG_PASSPHRASE_FILE" "$BACKUP_FILE" | gunzip -c
      else
        gpg --batch --yes --decrypt "$BACKUP_FILE" | gunzip -c
      fi
      ;;
    *.sql.gz)
      gunzip -c "$BACKUP_FILE"
      ;;
    *)
      echo "[vetra-restore] ERROR: Unsupported backup extension: $BACKUP_FILE" >&2
      exit 1
      ;;
  esac
}

echo "[vetra-restore] Restoring database from $BACKUP_FILE ($MODE)..."

if [ "$MODE" = "--docker" ]; then
  PG_USER="${POSTGRES_USER:-vetra}"
  PG_DB="${POSTGRES_DB:-vetra}"
  decrypt_stream | (cd "$APP_DIR" && docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB")
  echo "[vetra-restore] Post-restore integrity check:"
  (cd "$APP_DIR" && docker compose exec -T postgres psql -U "$PG_USER" -d "$PG_DB" -c 'SELECT count(*) AS users FROM "User"; SELECT count(*) AS reports FROM "Report"; SELECT count(*) AS events FROM "Event";')
elif [ "$MODE" = "--native" ]; then
  if [ -z "${DATABASE_URL:-}" ]; then
    echo "[vetra-restore] ERROR: DATABASE_URL must be set in $APP_DIR/.env." >&2
    exit 1
  fi
  decrypt_stream | psql -v ON_ERROR_STOP=1 "$DATABASE_URL"
  echo "[vetra-restore] Post-restore integrity check:"
  psql "$DATABASE_URL" -c 'SELECT count(*) AS users FROM "User"; SELECT count(*) AS reports FROM "Report"; SELECT count(*) AS events FROM "Event";'
else
  echo "Usage: $0 [--docker | --native] <path-to-backup-file>" >&2
  exit 1
fi

echo "[vetra-restore] Restore completed and verified successfully."
