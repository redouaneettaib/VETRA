#!/usr/bin/env bash
set -euo pipefail

# VETRA — ONSSA / DPA / DPPA / DCA — Linux Server Deployment Helper (Ubuntu / Debian)
# Usage:
#   sudo bash deploy/install-linux.sh --docker
#   sudo bash deploy/install-linux.sh --native

MODE="${1:-}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ "$MODE" != "--docker" ] && [ "$MODE" != "--native" ]; then
  echo "Usage: sudo bash deploy/install-linux.sh [--docker | --native]"
  exit 1
fi

ensure_env_file() {
  local env_file="$APP_DIR/.env"
  if [ -f "$env_file" ]; then
    echo "[vetra] Existing .env found at $env_file (preserving current values)."
    chmod 600 "$env_file"
    return
  fi

  echo "[vetra] Creating $env_file with freshly generated cryptographic secrets..."
  local pg_pass
  local session_secret
  pg_pass="$(openssl rand -hex 24)"
  session_secret="$(openssl rand -hex 32)"

  cp "$APP_DIR/.env.example" "$env_file"
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=${pg_pass}|" "$env_file"
  sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=${session_secret}|" "$env_file"
  if [ "$MODE" = "--native" ]; then
    sed -i "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://vetra:${pg_pass}@127.0.0.1:5432/vetra?schema=public|" "$env_file"
  fi
  chmod 600 "$env_file"
  echo "[vetra] Generated .env (permissions 600)."
  echo "[vetra] IMPORTANT: Set APP_URL=https://<your-domain>, configure SMTP/Brevo/Resend, and configure BACKUP_AGE_RECIPIENT or BACKUP_GPG_RECIPIENT in $env_file."
}

verify_health() {
  local port="${APP_PORT:-3000}"
  echo "[vetra] Waiting for http://127.0.0.1:${port}/api/health ..."
  for _ in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:${port}/api/health" >/dev/null 2>&1; then
      echo "[vetra] Health check OK:"
      curl -fsS "http://127.0.0.1:${port}/api/health"
      echo ""
      return 0
    fi
    sleep 2
  done
  echo "[vetra] WARNING: Health check did not return 200 within 60s. Inspect logs."
  return 1
}

if [ "$MODE" = "--docker" ]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo "[vetra] Docker is not installed. Install Docker Engine + docker-compose-plugin first."
    exit 1
  fi
  ensure_env_file
  echo "[vetra] Building and starting Docker Compose stack..."
  (cd "$APP_DIR" && docker compose up -d --build)
  verify_health
  echo "[vetra] Docker deployment complete. Initialize your admin account with:"
  echo "  SEED_ADMIN_EMAIL=admin@onssa.gov.ma SEED_ADMIN_PASSWORD='<strong-12+-chars>' docker compose exec -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD app npm run db:seed"
  exit 0
fi

# Native Linux deployment (systemd + local PostgreSQL + Node 22)
if [ "$(id -u)" -ne 0 ]; then
  echo "[vetra] Native deployment must be run as root (use sudo)."
  exit 1
fi

for cmd in node npm psql systemctl openssl curl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[vetra] Missing required command: $cmd. See DEPLOY_LINUX.md for package installation."
    exit 1
  fi
done

NODE_MAJOR="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "[vetra] Node.js 20+ (recommended 22 LTS) is required. Detected: $(node -v)"
  exit 1
fi

ensure_env_file

if ! id -u vetra >/dev/null 2>&1; then
  echo "[vetra] Creating dedicated system user 'vetra'..."
  useradd --system --home-dir /opt/vetra --shell /usr/sbin/nologin vetra
fi

if [ "$APP_DIR" != "/opt/vetra" ]; then
  echo "[vetra] Installing application files into /opt/vetra..."
  mkdir -p /opt/vetra
  rsync -a --delete --exclude node_modules --exclude .next --exclude .next-dev --exclude .git "$APP_DIR/" /opt/vetra/
  APP_DIR="/opt/vetra"
fi

chown -R vetra:vetra /opt/vetra
chmod 600 /opt/vetra/.env

echo "[vetra] Installing locked dependencies (npm ci), running Prisma migrations, and building..."
su -s /bin/bash vetra -c "
  set -euo pipefail
  cd /opt/vetra
  set -a
  source /opt/vetra/.env
  set +a
  npm ci --no-audit --no-fund
  npx prisma generate
  npx prisma migrate deploy
  npm run build
"

echo "[vetra] Installing and starting systemd service vetra.service..."
cp /opt/vetra/deploy/vetra.service /etc/systemd/system/vetra.service
systemctl daemon-reload
systemctl enable vetra.service
systemctl restart vetra.service

verify_health
echo "[vetra] Native Linux deployment complete."
echo "[vetra] Next steps: configure HTTPS Nginx using /opt/vetra/deploy/nginx-vetra.conf (HTTPS mandatory), run deploy/harden-server.sh, and configure encrypted daily backups."
