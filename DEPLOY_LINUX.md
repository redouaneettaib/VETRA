# Deploying VETRA / e-Reporting (ONSSA — DPA / DPPA / DCA) on a Linux Server

VETRA supports two hardened production deployment paths on Linux (**Ubuntu 22.04/24.04 LTS**, **Debian 12**, **Rocky / RHEL 9**):

1. **Option A — Docker Compose (Recommended)**: Isolated PostgreSQL 16 + minimal read-only Node.js 22 container (`cap_drop: ALL`, `no-new-privileges`, versioned Prisma migrations, health checks).
2. **Option B — Native Linux (`systemd` + PostgreSQL + Nginx)**: Direct VM or bare-metal installation under a dedicated unprivileged `vetra` user.

> **Mandatory Production Security Rule**: Production MUST run exclusively over **HTTPS (TLS 1.2 / 1.3)** using an official ONSSA certificate (or Certbot). HTTP-only production deployment is prohibited: session cookies are unconditionally `HttpOnly; Secure; SameSite=Strict` in production.

---

## 1. Prerequisites

- Linux server (4 vCPU, 4 GB+ RAM, 40 GB+ SSD recommended for consolidated PDF/Excel generation)
- Official DNS record (e.g. `vetra.onssa.gov.ma`) and TLS certificate
- Firewall allowing only ports **22** (SSH key-only), **80** (301 redirect to HTTPS), and **443** (HTTPS). Ports **3000** and **5432** remain bound to `127.0.0.1` / internal Docker network.

Run the baseline Linux hardening script first:
```bash
sudo bash /opt/vetra/deploy/harden-server.sh
```

---

## 2. Option A — Docker Compose Deployment (Recommended)

### 2.1 Install Docker Engine & Compose Plugin
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg openssl age
curl -fsSL https://get.docker.com | sudo sh
```

### 2.2 Configure `.env` (Permissions `600`)
```bash
cd /opt/vetra
sudo bash deploy/install-linux.sh --docker
```
Or prepare `.env` manually:
```bash
cp .env.example .env
chmod 600 .env
```
Verify these required production variables in `.env`:
- `APP_URL=https://vetra.onssa.gov.ma` *(mandatory for strict CSRF origin checks)*
- `POSTGRES_PASSWORD` (`openssl rand -hex 24`)
- `SESSION_SECRET` (`openssl rand -hex 32`)
- `SESSION_IDLE_MINUTES=30` *(30-minute inactivity timeout, 12-hour hard cap)*
- `REQUIRE_LOGIN_OTP=true` *(mandatory in production for `ADMIN_NATIONAL`, `DIRECTION_CENTRALE`, `DIRECTION_DPPA`, and `DIRECTION_DCA`)*
- `AUTO_DB_MIGRATE=true` *(runs versioned `prisma migrate deploy`; `prisma db push` is never used in production)*
- `DEMO_MODE=false` *(demo code is completely disabled in production)*
- `ENABLE_EXTERNAL_AI=false` & `GEMINI_API_KEY=` *(keep disabled unless formal written ONSSA/CNDP/DGSSI authorization is obtained — see Section 6)*
- Mail provider (`BREVO_*`, `RESEND_*`, or `SMTP_*`)
- Encrypted backup recipient (`BACKUP_AGE_RECIPIENT` or `BACKUP_GPG_RECIPIENT`) and `BACKUP_OFFSITE_TARGET`

*(Recommended before production freeze)* Pin Docker base images by digest in `.env`:
```bash
docker buildx imagetools inspect node:22.14.0-bookworm-slim
docker buildx imagetools inspect postgres:16.8-alpine
# Set NODE_IMAGE=node:22.14.0-bookworm-slim@sha256:... and POSTGRES_IMAGE=postgres:16.8-alpine@sha256:... in .env
```

### 2.3 Build, Start & Verify
```bash
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:3000/api/health
```
Expected response: `{"status":"ok","mode":"production","database":"connected",...}`.

### 2.4 Initialize Regions, Divisions & National Admin (One-Off Setup Profile)
Because `src/` and `tsx` are stripped from the production runtime image, seeding runs via the isolated `setup` profile:
```bash
SEED_ADMIN_EMAIL="admin@onssa.gov.ma" \
SEED_ADMIN_PASSWORD="ReplaceWithStrongPassword12!#" \
docker compose --profile setup run --rm seed
```
*(Password policy enforces 12+ characters, 3+ character classes, and blocks common passwords.)*

---

## 3. Option B — Native Linux Deployment (`systemd` + PostgreSQL + Nginx)

```bash
sudo apt-get update
sudo apt-get install -y curl gnupg ca-certificates openssl rsync nginx postgresql postgresql-contrib age
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
```

Create PostgreSQL role & database:
```bash
sudo -u postgres psql -c "CREATE USER vetra WITH PASSWORD 'CHANGE_ME_STRONG_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE vetra OWNER vetra;"
```

Deploy via the installer (uses `npm ci` + `npx prisma migrate deploy` + `npm run build`):
```bash
cd /opt/vetra
sudo bash deploy/install-linux.sh --native
sudo systemctl status vetra
```

---

## 4. Hardened Nginx Reverse Proxy & Mandatory HTTPS

The included `deploy/nginx-vetra.conf` enforces:
- Unconditional `301` redirect from port 80 to HTTPS port 443
- TLS 1.2 / 1.3 with HSTS (`max-age=31536000; includeSubDomains; preload`)
- Strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`
- Non-spoofable proxy headers (`X-Real-IP $remote_addr`, `X-Forwarded-For $remote_addr`, `X-Forwarded-Host $host`)
- Rate limiting (`limit_req`) on `/api/login`, `/api/otp/verify`, `/api/password/`, `/api/ai/`, and `/api/`

Install and enable:
```bash
sudo cp /opt/vetra/deploy/nginx-vetra.conf /etc/nginx/sites-available/vetra
sudo sed -i 's/vetra.onssa.gov.ma/your-real-domain.ma/g' /etc/nginx/sites-available/vetra
sudo ln -sf /etc/nginx/sites-available/vetra /etc/nginx/sites-enabled/vetra
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

---

## 5. Encrypted Backups, Off-Site Replication & Disaster Recovery (PRA / PCA)

### 5.1 Recovery Objectives
- **RPO (Recovery Point Objective)**: 24 hours (daily automated encrypted backup at 02:30 UTC; can be scheduled every 6 hours for stricter RPO).
- **RTO (Recovery Time Objective)**: < 2 hours on a replacement Linux host.

### 5.2 Generate Encryption Key Pair (`age`)
```bash
age-keygen -o /root/vetra-backup-age.key
chmod 600 /root/vetra-backup-age.key
# Copy the public key (age1...) into BACKUP_AGE_RECIPIENT in /opt/vetra/.env
# Store /root/vetra-backup-age.key in the ONSSA offline vault and REMOVE it from the production server!
```

### 5.3 Schedule Daily Encrypted Backups + Off-Site Copy
```bash
sudo chmod +x /opt/vetra/deploy/backup-db.sh /opt/vetra/deploy/restore-db.sh
# Add to root crontab (sudo crontab -e):
30 2 * * * /opt/vetra/deploy/backup-db.sh --docker /var/backups/vetra >> /var/log/vetra-backup.log 2>&1
```
The script refuses unencrypted production dumps, generates `.sha256` checksums, and replicates to `BACKUP_OFFSITE_TARGET` (`rsync` or `rclone`).

### 5.4 Mandatory Restore Drill (Test Before Go-Live & Quarterly)
```bash
BACKUP_AGE_IDENTITY=/secure-vault/vetra-backup-age.key \
/opt/vetra/deploy/restore-db.sh --docker /var/backups/vetra/vetra_YYYYMMDDTHHMMSSZ.sql.gz.age
```

---

## 6. Governance, CNDP Compliance & External AI Policy

- **CNDP (Law 09-08 — Personal Data)**: VETRA stores agent identity fields (`name`, `firstName`, `email`, `phone`) and append-only audit logs (`Event`: actor, timestamp, action, IP address). File the CNDP processing declaration before opening access to users, define data/audit retention schedules (recommended: 5 years for sanitary reports, 1–2 years archived for security audit logs), and publish legal notices.
- **External AI Data Sovereignty (Google Gemini — CNDP / DGSSI)**:
  - **Disabled by default in production** (`ENABLE_EXTERNAL_AI=false` and empty `GEMINI_API_KEY`).
  - If enabled after **formal written authorization from ONSSA leadership and RSSI**, document exactly what is transmitted to Google Gemini: **aggregated sanitary reporting figures and user prompts from the Direction centrale / DPPA / DCA analytical module** (never passwords, tokens, or personal credentials). Keep disabled whenever cross-border transfer is not approved.

---

## 7. Production Operations Checklist (All 10 Readiness Pillars)

1. **CI/CD (`.github/workflows/ci.yml`)**: Runs `npm ci`, `prisma generate`, `tsc --noEmit`, `vitest run`, `npm audit --omit=dev --audit-level=high`, `next build`, and Trivy Docker image scan on every push and PR.
2. **Supervision & Alerting**: Forward `journalctl -u vetra`, Docker logs, and `/var/log/nginx/{access,error}.log` to a central SIEM/log collector (rsyslog/Loki/ELK). Configure alerts on: HTTP `5xx` spikes, repeated `LOGIN_FAILED` / `ACCOUNT_LOCKED` audit events (`GET /api/admin/audit-logs`), `/api/health` non-200, disk usage > 80%, and missed/failed daily backup runs.
3. **Penetration Test / DGSSI Review**: Complete an external web/infrastructure pentest or DGSSI security review on the staging server before opening production to end users.
4. **Secret Management & Rotation**: Store `.env` with `chmod 600` (owned by `root`/`vetra`). Rotate `SESSION_SECRET` (invalidates all active cookies cleanly), `POSTGRES_PASSWORD`, and mail/API keys every 6–12 months or immediately after staff departure or suspected compromise.
5. **Server Hardening**: Executed via `deploy/harden-server.sh` (UFW 22/80/443, SSH key-only, `PermitRootLogin no`, Fail2ban, unattended security upgrades).
6. **PRA / PCA**: Automated encrypted backups + off-site sync + documented quarterly restore drill (`deploy/restore-db.sh`).
7. **Staging vs. Production Isolation**: Maintain a dedicated staging/recette instance with synthetic demo data (`DEMO_MODE=true` + `npm run db:seed:demo` ONLY on staging). Never run `db:seed:demo` or set `DEMO_MODE=true` in production.
8. **Load Testing**: Before rollout, load-test concurrent monthly submission peaks and heavy consolidated Excel/PDF exports (`/api/reports/export`, `/api/dppa/export`) against staging to size CPU/RAM and verify Nginx timeouts.
9. **Audit Trail Integrity**: The `"Event"` table is protected by a PostgreSQL `BEFORE UPDATE OR DELETE` trigger (`event_append_only_guard`) and `ON DELETE RESTRICT` on `User` (users are logically deactivated, never deleted).
10. **Deployment, Rollback & Incident Response Runbook**:
    - **Update**: Take an immediate encrypted backup (`backup-db.sh`), pull signed release tag, run `docker compose up -d --build` (or `install-linux.sh --native`), verify `/api/health`.
    - **Rollback**: Re-deploy previous git tag/Docker image; if a schema migration must be reverted, restore the pre-release encrypted backup via `restore-db.sh`.
    - **Incident Response**: On suspected account compromise, disable the user account in Administration (immediately revokes all sessions via `sessionVersion`), inspect `GET /api/admin/audit-logs` and Nginx logs, rotate affected secrets (`SESSION_SECRET` to terminate all sessions globally), and notify the ONSSA RSSI.
