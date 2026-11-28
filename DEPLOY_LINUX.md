# Deploying VETRA (ONSSA / DPA) on a Linux Server

VETRA supports two turnkey production deployment paths on Linux (**Ubuntu 22.04/24.04**, **Debian 12**, **Rocky / RHEL 9**):

1. **Option A — Docker Compose (Recommended)**: Isolated PostgreSQL 16 + hardened multi-stage Node.js 22 container with automatic schema sync and health checks.
2. **Option B — Native Linux (`systemd` + PostgreSQL + Nginx)**: Direct bare-metal or VM installation running under a dedicated unprivileged `vetra` user.

---

## Prerequisites

- Linux server (2 vCPU, 2 GB+ RAM, 20 GB+ disk recommended)
- Domain name pointing to the server IP (for HTTPS via Let's Encrypt / Certbot)
- Ports **80** and **443** open in your firewall (`ufw allow 80,443/tcp`), while **3000** and **5432** stay bound to `127.0.0.1` / internal Docker network

---

## Option A — Docker Compose Deployment (Recommended)

### 1. Install Docker Engine & Compose Plugin (Ubuntu/Debian)
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg openssl
curl -fsSL https://get.docker.com | sudo sh
```

### 2. Configure `.env` and Launch
Clone or upload the project to `/opt/vetra`, then either run the helper script:
```bash
cd /opt/vetra
sudo bash deploy/install-linux.sh --docker
```

Or configure manually:
```bash
cd /opt/vetra
cp .env.example .env
chmod 600 .env
```
Edit `.env` and set at least:
- `POSTGRES_PASSWORD` (strong password, e.g. `openssl rand -hex 24`)
- `SESSION_SECRET` (minimum 32 characters, e.g. `openssl rand -hex 32`)
- Mail settings (`BREVO_*`, `RESEND_*`, or `SMTP_*`) if `REQUIRE_LOGIN_OTP=true`
- `GEMINI_API_KEY` (optional, enables Direction centrale AI analysis)

Build and start the stack:
```bash
docker compose up -d --build
```

Verify container health:
```bash
docker compose ps
curl -s http://127.0.0.1:3000/api/health
```
Expected response: `{"status":"ok","mode":"production","database":"connected",...}`.

### 3. Initialize the 12 Regions, 12 Divisions & National Admin
Run once on a fresh database (pass credentials via environment variables, never commit them):
```bash
SEED_ADMIN_EMAIL="admin@onssa.gov.ma" \
SEED_ADMIN_PASSWORD="ReplaceWithStrongPassword12+" \
docker compose exec -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD app npm run db:seed
```

*(Optional — staging/training server only)* Load the full demo reporting dataset:
```bash
DEMO_USER_PASSWORD="ReplaceWithDemoPassword12+" \
docker compose exec -e DEMO_USER_PASSWORD app npm run db:seed:demo
```

---

## Option B — Native Linux Deployment (`systemd` + PostgreSQL + Nginx)

### 1. Install Node.js 22 LTS, PostgreSQL 16, and Nginx (Ubuntu/Debian)
```bash
sudo apt-get update
sudo apt-get install -y curl gnupg ca-certificates openssl rsync nginx postgresql postgresql-contrib
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### 2. Create the PostgreSQL Role and Database
```bash
sudo -u postgres psql -c "CREATE USER vetra WITH PASSWORD 'CHANGE_ME_STRONG_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE vetra OWNER vetra;"
```

### 3. Configure `.env` and Run the Installer
Place the project in `/opt/vetra`, create `/opt/vetra/.env` from `.env.example` (set `DATABASE_URL=postgresql://vetra:CHANGE_ME_STRONG_PASSWORD@127.0.0.1:5432/vetra?schema=public` and a 32+ char `SESSION_SECRET`), then run:
```bash
cd /opt/vetra
sudo bash deploy/install-linux.sh --native
```

Check service status and logs:
```bash
sudo systemctl status vetra
sudo journalctl -u vetra -f
curl -s http://127.0.0.1:3000/api/health
```

Seed the initial national admin account:
```bash
sudo -u vetra bash -c '
  cd /opt/vetra && set -a && source .env && set +a && \
  SEED_ADMIN_EMAIL="admin@onssa.gov.ma" \
  SEED_ADMIN_PASSWORD="ReplaceWithStrongPassword12+" \
  npm run db:seed
'
```

---

## Reverse Proxy & HTTPS with Nginx + Certbot

1. Copy the Nginx configuration and replace `vetra.example.com` with your domain:
   ```bash
   sudo cp /opt/vetra/deploy/nginx-vetra.conf /etc/nginx/sites-available/vetra
   sudo sed -i 's/vetra.example.com/vetra.your-domain.ma/g' /etc/nginx/sites-available/vetra
   sudo ln -sf /etc/nginx/sites-available/vetra /etc/nginx/sites-enabled/vetra
   sudo rm -f /etc/nginx/sites-enabled/default
   ```
2. Issue an automated TLS certificate with Certbot:
   ```bash
   sudo apt-get install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d vetra.your-domain.ma
   sudo nginx -t && sudo systemctl reload nginx
   ```

### Internal LAN Deployment Without HTTPS (Testing / Intranet Only)
By default, VETRA enforces `Secure` session cookies (`COOKIE_SECURE=true`). If you deploy strictly on an isolated internal HTTP LAN without TLS:
1. Set `COOKIE_SECURE=false` and `APP_BIND_IP=0.0.0.0` (Docker) in `.env`.
2. Restart the app (`docker compose up -d` or `sudo systemctl restart vetra`).
3. Re-enable `COOKIE_SECURE=true` as soon as HTTPS is configured.

---

## Automated Daily Backups

Make the backup script executable and add a cron job (`sudo crontab -e`):
```bash
sudo chmod +x /opt/vetra/deploy/backup-db.sh
# Docker Compose deployment:
30 2 * * * /opt/vetra/deploy/backup-db.sh --docker /var/backups/vetra
# Native PostgreSQL deployment:
30 2 * * * /opt/vetra/deploy/backup-db.sh --native /var/backups/vetra
```

To restore a backup:
```bash
# Docker Compose:
gunzip -c /var/backups/vetra/vetra_YYYYMMDDTHHMMSSZ.sql.gz | docker compose exec -T postgres psql -U vetra vetra
```

---

## Updating VETRA

- **Docker Compose**:
  ```bash
  cd /opt/vetra
  git pull
  docker compose up -d --build
  ```
- **Native Linux**:
  ```bash
  cd /opt/vetra
  git pull
  sudo bash deploy/install-linux.sh --native
  ```
