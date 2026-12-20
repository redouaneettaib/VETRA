#!/usr/bin/env bash
set -euo pipefail

# VETRA — Linux Server Hardening Helper (Ubuntu 22.04/24.04 & Debian 12)
# Configures UFW firewall (22, 80, 443 only), Fail2ban (SSH + Nginx),
# automatic security updates (unattended-upgrades), and audits SSH configuration.
#
# Usage:
#   sudo bash deploy/harden-server.sh

if [ "$(id -u)" -ne 0 ]; then
  echo "[vetra-harden] Run this script as root (sudo)." >&2
  exit 1
fi

echo "[vetra-harden] Installing ufw, fail2ban, unattended-upgrades, age..."
apt-get update -y
apt-get install -y --no-install-recommends ufw fail2ban unattended-upgrades age

# 1. Firewall: deny incoming by default; allow only SSH, HTTP (for 301->HTTPS), and HTTPS
echo "[vetra-harden] Configuring UFW firewall..."
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 2. Automatic security patches
echo "[vetra-harden] Enabling unattended security upgrades..."
cat <<'EOF' >/etc/apt/apt.conf.d/20auto-upgrades
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

# 3. Fail2ban protection for SSH & Nginx auth endpoints
echo "[vetra-harden] Configuring Fail2ban jails..."
cat <<'EOF' >/etc/fail2ban/jail.d/vetra.local
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5

[sshd]
enabled = true

[nginx-limit-req]
enabled = true
port = http,https
logpath = /var/log/nginx/error.log
maxretry = 10
EOF
systemctl enable --now fail2ban
systemctl restart fail2ban

# 4. SSH hardening drop-in (only enforce key-only if an authorized_keys file already exists)
if [ -s /root/.ssh/authorized_keys ] || find /home -maxdepth 3 -name authorized_keys -size +0c 2>/dev/null | grep -q .; then
  echo "[vetra-harden] Writing hardened SSH drop-in (/etc/ssh/sshd_config.d/99-vetra-hardening.conf)..."
  cat <<'EOF' >/etc/ssh/sshd_config.d/99-vetra-hardening.conf
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
X11Forwarding no
MaxAuthTries 3
EOF
  sshd -t && systemctl reload ssh || systemctl reload sshd
else
  echo "[vetra-harden] WARNING: No SSH authorized_keys detected yet. Add your SSH public key first, then disable PasswordAuthentication and PermitRootLogin."
fi

echo "[vetra-harden] Server hardening complete. Active firewall rules:"
ufw status verbose
