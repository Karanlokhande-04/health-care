#!/usr/bin/env bash
# VitalCare OPD v2 — Azure for Students B1s (1 GB RAM, Central India) Provisioning Script
# Target OS: Ubuntu 24.04 LTS (x86_64)
# Idempotent: safe to re-run after partial failures or OS updates.
#
# WARNING: This script enables UFW with DEFAULT DENY INCOMING and ZERO open inbound ports.
# Ensure you have Azure Serial Console access OR an already-verified Cloudflare Tunnel
# before running this on a live VM, or run with SKIP_UFW_ENABLE=1 first.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SWAP_FILE="/swapfile"
SWAP_SIZE="2G"
PG_VERSION="16"
PG_CONF_DIR="/etc/postgresql/${PG_VERSION}/main/conf.d"
PG_TUNE_FILE="${PG_CONF_DIR}/99-vitalcare-1gb.conf"
SYSCTL_FILE="/etc/sysctl.d/99-vitalcare-b1s.conf"
OOMD_DROPIN_DIR="/etc/systemd/oomd.conf.d"
OOMD_DROPIN_FILE="${OOMD_DROPIN_DIR}/99-vitalcare.conf"
VITALCARE_USER="vitalcare"
APP_ROOT="/opt/vitalcare"
LOG_DIR="/var/log/vitalcare"
BACKUP_DIR="/var/backups/vitalcare"
ETC_DIR="/etc/vitalcare"
MONITOR_STATE_DIR="/var/lib/vitalcare-monitor"
SERVICE_SRC="${SCRIPT_DIR}/vitalcare-api.service"
SERVICE_DST="/etc/systemd/system/vitalcare-api.service"
NODE_MAJOR="${NODE_MAJOR:-22}"
# Safe default: prepare UFW deny-all rules WITHOUT locking out SSH before Cloudflare Tunnel is verified.
# Pass SKIP_UFW_ENABLE=0 only after confirming Cloudflare Zero Trust Tunnel / Serial Console access.
SKIP_UFW_ENABLE="${SKIP_UFW_ENABLE:-1}"

log() {
  printf '[%s] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*"
}

die() {
  printf '[%s] ERROR: %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*" >&2
  exit 1
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    die "Please run as root (e.g., sudo bash $0)."
  fi
}

check_os() {
  if [[ -r /etc/os-release ]]; then
    # shellcheck disable=SC1091
    source /etc/os-release
    if [[ "${ID:-}" != "ubuntu" || "${VERSION_ID:-}" != "24.04" ]]; then
      log "WARNING: Expected Ubuntu 24.04 LTS, detected ${PRETTY_NAME:-unknown}. Proceeding carefully."
    else
      log "Detected ${PRETTY_NAME}."
    fi
  fi
}

setup_swap() {
  log "Configuring ${SWAP_SIZE} swapfile at ${SWAP_FILE}..."
  if ! swapon --show=NAME --noheadings | grep -qx "${SWAP_FILE}"; then
    if [[ ! -f "${SWAP_FILE}" ]]; then
      if ! fallocate -l "${SWAP_SIZE}" "${SWAP_FILE}" 2>/dev/null; then
        dd if=/dev/zero of="${SWAP_FILE}" bs=1M count=2048 status=none
      fi
    fi
    chmod 600 "${SWAP_FILE}"
    # Ensure swap header exists before enabling.
    if ! file -s "${SWAP_FILE}" | grep -qi "swap file"; then
      mkswap "${SWAP_FILE}" >/dev/null
    fi
    swapon "${SWAP_FILE}"
  else
    log "Swapfile ${SWAP_FILE} is already active."
  fi

  if ! grep -qE "^${SWAP_FILE}[[:space:]]" /etc/fstab; then
    printf '%s none swap sw 0 0\n' "${SWAP_FILE}" >> /etc/fstab
    log "Added ${SWAP_FILE} to /etc/fstab."
  fi

  cat > "${SYSCTL_FILE}" <<'EOF'
# VitalCare OPD v2 — 1 GB RAM (Azure B1s) VM memory tuning
vm.swappiness=10
vm.vfs_cache_pressure=50
EOF
  sysctl --system >/dev/null
  log "Applied sysctl tuning (${SYSCTL_FILE}, vm.swappiness=10)."
}

setup_oomd() {
  log "Configuring systemd-oomd..."
  mkdir -p "${OOMD_DROPIN_DIR}"
  cat > "${OOMD_DROPIN_FILE}" <<'EOF'
[OOM]
SwapUsedLimit=90%
DefaultMemoryPressureLimit=60%
DefaultMemoryPressureDurationSec=20s
EOF

  if ! dpkg -s systemd-oomd >/dev/null 2>&1; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq systemd-oomd
  fi

  systemctl enable --now systemd-oomd
  # Ensure user/system slices are tracked lightly without killing postgres unexpectedly.
  mkdir -p /etc/systemd/system/vitalcare-api.service.d
  cat > /etc/systemd/system/vitalcare-api.service.d/oomd.conf <<'EOF'
[Service]
ManagedOOMMemoryPressure=kill
ManagedOOMMemoryPressureLimit=80%
OOMScoreAdjust=200
EOF
  log "systemd-oomd enabled and configured."
}

install_packages() {
  log "Installing minimal system packages..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq \
    ca-certificates \
    curl \
    gnupg \
    file \
    jq \
    cron \
    ufw \
    fail2ban \
    age \
    rclone \
    "postgresql-${PG_VERSION}" \
    "postgresql-${PG_VERSION}-contrib" || {
      log "postgresql-${PG_VERSION}-contrib not found as separate package; verifying contrib extensions directly."
      apt-get install -y -qq "postgresql-${PG_VERSION}"
    }

  # Verify btree_gist extension control file is present for PostgreSQL exclusion constraints.
  local pg_ext_dir="/usr/share/postgresql/${PG_VERSION}/extension"
  if [[ -f "${pg_ext_dir}/btree_gist.control" ]]; then
    log "Verified PostgreSQL btree_gist extension is installed."
  else
    log "WARNING: btree_gist.control not found in ${pg_ext_dir}. Ensure postgresql-contrib is installed before running migrations."
  fi

  systemctl enable --now cron
  systemctl enable --now fail2ban
}

install_node() {
  local need_install=1
  if command -v node >/dev/null 2>&1; then
    local current_major
    current_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
    if [[ "${current_major}" -ge 22 ]]; then
      log "Node.js v$(node -v | tr -d 'v') already installed at $(command -v node)."
      need_install=0
    fi
  fi

  if [[ "${need_install}" -eq 1 ]]; then
    log "Installing Node.js ${NODE_MAJOR}.x LTS from NodeSource..."
    export DEBIAN_FRONTEND=noninteractive
    mkdir -p /etc/apt/keyrings
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
      | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
    chmod 644 /etc/apt/keyrings/nodesource.gpg
    printf 'deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_%s.x nodistro main\n' \
      "${NODE_MAJOR}" > /etc/apt/sources.list.d/nodesource.list
    apt-get update -qq
    apt-get install -y -qq nodejs
    log "Installed Node.js $(node -v) at $(command -v node)."
  fi
}

tune_postgres() {
  log "Tuning PostgreSQL ${PG_VERSION} strictly for 1 GB RAM (loopback only, UTC)..."
  [[ -d "${PG_CONF_DIR}" ]] || die "PostgreSQL config directory ${PG_CONF_DIR} not found."

  cat > "${PG_TUNE_FILE}" <<'EOF'
# VitalCare OPD v2 — PostgreSQL 16 tuning for Azure B1s (1 GB RAM)
# Managed by infra/azure/provision-b1s.sh

listen_addresses = '127.0.0.1'
timezone = 'UTC'
log_timezone = 'UTC'

# Memory (strictly capped for 1 GB total RAM alongside Node API & OS)
shared_buffers = 128MB
work_mem = 2MB
maintenance_work_mem = 32MB
effective_cache_size = 384MB
wal_buffers = 4MB
huge_pages = off

# Connections (matched to API DB_POOL_MAX=10 + maintenance headroom)
max_connections = 25

# WAL & checkpoints (keep disk usage bounded on small B1s OS disk)
min_wal_size = 80MB
max_wal_size = 512MB
checkpoint_completion_target = 0.9

# Security & observability
password_encryption = scram-sha-256
log_min_duration_statement = 1000
EOF
  chmod 644 "${PG_TUNE_FILE}"
  systemctl enable postgresql >/dev/null 2>&1 || systemctl enable "postgresql@${PG_VERSION}-main"
  systemctl restart postgresql
  log "PostgreSQL ${PG_VERSION} tuned and restarted."
}

setup_firewall() {
  log "Configuring UFW (default deny incoming, default allow outgoing — 0 inbound ports open)..."
  ufw --force reset >/dev/null
  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  # Ensure loopback remains implicitly allowed by UFW before.rules.

  if [[ "${SKIP_UFW_ENABLE}" == "1" ]]; then
    log "SKIP_UFW_ENABLE=1 set: UFW rules configured but NOT enabled. Run 'ufw --force enable' after verifying Cloudflare Tunnel/Serial Console access."
  else
    if ! systemctl is-active --quiet cloudflared; then
      die "cloudflared is not active — refusing to enable UFW with 0 inbound ports (risk of SSH lockout). Start cloudflared first or keep SKIP_UFW_ENABLE=1."
    fi
    ufw --force enable >/dev/null
    ufw status verbose
    log "UFW enabled with 0 inbound ports open."
  fi
}

setup_fail2ban() {
  log "Configuring minimal fail2ban jail..."
  cat > /etc/fail2ban/jail.d/99-vitalcare.local <<'EOF'
[DEFAULT]
bantime  = 1h
findtime = 10m
maxretry = 5

[sshd]
enabled = true
EOF
  systemctl restart fail2ban
}

setup_user_and_dirs() {
  log "Creating non-root system user '${VITALCARE_USER}' and directories..."
  if ! id -u "${VITALCARE_USER}" >/dev/null 2>&1; then
    useradd \
      --system \
      --user-group \
      --home-dir "${APP_ROOT}" \
      --shell /usr/sbin/nologin \
      --comment "VitalCare OPD API service" \
      "${VITALCARE_USER}"
    log "Created system user '${VITALCARE_USER}'."
  else
    log "System user '${VITALCARE_USER}' already exists."
  fi

  install -d -m 755 -o "${VITALCARE_USER}" -g "${VITALCARE_USER}" "${APP_ROOT}"
  install -d -m 750 -o "${VITALCARE_USER}" -g "${VITALCARE_USER}" "${LOG_DIR}"
  install -d -m 700 -o root -g root "${BACKUP_DIR}"
  install -d -m 700 -o root -g root "${ETC_DIR}"
  install -d -m 700 -o root -g root "${MONITOR_STATE_DIR}"
  log "Directories created: ${APP_ROOT}, ${LOG_DIR}, ${BACKUP_DIR} (700), ${ETC_DIR} (700)."
}

install_systemd_unit() {
  if [[ -f "${SERVICE_SRC}" ]]; then
    log "Installing systemd unit from ${SERVICE_SRC} -> ${SERVICE_DST}..."
    install -m 644 -o root -g root "${SERVICE_SRC}" "${SERVICE_DST}"
    systemctl daemon-reload
    log "Installed ${SERVICE_DST}. Enable after deploying code & /etc/vitalcare/api.env."
  else
    log "NOTE: ${SERVICE_SRC} not found alongside this script. Copy infra/azure/vitalcare-api.service to ${SERVICE_DST} and run 'systemctl daemon-reload'."
  fi
}

print_next_steps() {
  cat <<'EOF'

==============================================================================
  VitalCare OPD v2 — Provisioning Complete! Manual Steps Remaining:
==============================================================================

1. VERIFY AZURE NSG (Network Security Group):
   - In Azure Portal -> VM -> Networking -> Network settings:
   - Delete any public Inbound SSH (22), HTTP (80), HTTPS (443), or 5432 rules.
   - Only default Azure platform rules should remain (0 public inbound ports).
   - Keep Azure Serial Console enabled for emergency break-glass access.

2. CREATE POSTGRESQL ROLE & DATABASE (with btree_gist):
   sudo -u postgres psql -c "CREATE ROLE vitalcare_app WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_PASSWORD';"
   sudo -u postgres psql -c "CREATE DATABASE vitalcare_opd OWNER vitalcare_app;"
   sudo -u postgres psql -d vitalcare_opd -c "CREATE EXTENSION IF NOT EXISTS btree_gist;"

3. CREATE ENV FILES (root-only, chmod 600 — NEVER commit to Git or Gists):
   - /etc/vitalcare/api.env     (DATABASE_URL, SESSION_SECRET, NODE_ENV=production, API_HOST=127.0.0.1, API_PORT=4000, CORS_ORIGIN, ...)
   - /etc/vitalcare/monitor.env (optional: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID)
   chmod 600 /etc/vitalcare/api.env /etc/vitalcare/monitor.env

4. INSTALL & CONFIGURE CLOUDFLARE ZERO TRUST TUNNEL (zero inbound ports):
   - Install cloudflared from Cloudflare's official apt repository.
   - Create tunnel in Zero Trust Dashboard -> Networks -> Tunnels.
   - Configure ingress per infra/cloudflare/tunnel-config.yml.example:
       api.yourhospital.in -> http://127.0.0.1:4000
       ssh.yourhospital.in -> ssh://127.0.0.1:22 (gated behind Cloudflare Access Email OTP!)
       catch-all           -> http_status:404
   - Install service with your tunnel token:
       sudo cloudflared service install <TUNNEL_TOKEN>

5. GENERATE AGE BACKUP KEYPAIR (OFFLINE ADMIN LAPTOP ONLY!):
   - On a secure offline laptop (NOT on this VM):
       age-keygen -o vitalcare-backup.key
   - Store vitalcare-backup.key in 2 offline/encrypted places (password manager + USB safe).
   - Copy ONLY the PUBLIC key (starts with "age1...") to this VM:
       sudo install -m 600 /dev/null /etc/vitalcare/backup.pub
       sudo tee /etc/vitalcare/backup.pub <<< 'age1REPLACE_WITH_PUBLIC_KEY'
   - NEVER place the private key on the VM or in any cloud repo/Gist.

6. CONFIGURE CLOUDFLARE R2 FOR ENCRYPTED BACKUPS:
   - Create private R2 bucket: vitalcare-backups (zero public access).
   - Create scoped R2 API token (Object Read & Write for vitalcare-backups only).
   - Run as root:
       sudo rclone config
     Create S3-compatible remote named "r2" (provider: Cloudflare).

7. DEPLOY APP, START SERVICE & INSTALL CRON JOBS:
   - Deploy built monorepo artifact to /opt/vitalcare (owned by vitalcare:vitalcare).
   - Run DB migrations against local PostgreSQL.
   - Enable API service:
       sudo systemctl enable --now vitalcare-api.service
       curl -sf http://127.0.0.1:4000/ready
   - Install root crontab entries:
       0 2 * * *    /opt/vitalcare/infra/backup/backup-pg.sh >> /var/log/vitalcare/backup.log 2>&1
       */5 * * * *  /opt/vitalcare/infra/monitor/health-check.sh >> /var/log/vitalcare/health.log 2>&1

==============================================================================
EOF
}

main() {
  require_root
  check_os
  setup_swap
  setup_oomd
  install_packages
  install_node
  tune_postgres
  setup_fail2ban
  setup_user_and_dirs
  install_systemd_unit
  setup_firewall
  print_next_steps
}

main "$@"
