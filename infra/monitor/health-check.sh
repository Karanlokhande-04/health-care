#!/usr/bin/env bash
# VitalCare OPD v2 — Lightweight 5-Minute Health & Upgrade-Trigger Monitor
# Cron: */5 * * * * /opt/vitalcare/infra/monitor/health-check.sh >> /var/log/vitalcare/health.log 2>&1
#
# Zero heavy agents — pure bash + curl + awk + psql.
# Optional Telegram alerts configured via /etc/vitalcare/monitor.env:
#   TELEGRAM_BOT_TOKEN=...
#   TELEGRAM_CHAT_ID=...
#   ALERT_COOLDOWN_SECONDS=3600

set -euo pipefail
umask 077

MONITOR_ENV="${MONITOR_ENV:-/etc/vitalcare/monitor.env}"
if [[ -r "${MONITOR_ENV}" ]]; then
  # shellcheck disable=SC1090
  source "${MONITOR_ENV}"
fi

API_READY_URL="${API_READY_URL:-http://127.0.0.1:4000/ready}"
PG_DB="${PG_DB:-vitalcare_opd}"
BACKUP_TS_FILE="${BACKUP_TS_FILE:-/var/backups/vitalcare/last_success.timestamp}"
STATE_DIR="${STATE_DIR:-/var/lib/vitalcare-monitor}"
ALERT_COOLDOWN_SECONDS="${ALERT_COOLDOWN_SECONDS:-3600}"

MIN_AVAIL_RAM_MB=150
RAM_STREAK_SECONDS=$((3 * 24 * 3600)) # 3 consecutive days = Month-10 upgrade trigger
MAX_DISK_PCT=75
DB_WARN_BYTES=$((400 * 1024 * 1024))  # 400 MB = upgrade warning
MAX_BACKUP_AGE_SECONDS=$((26 * 3600)) # 26 hours

NOW_EPOCH="$(date -u +%s)"
HOST_TAG="$(hostname)"

mkdir -p "${STATE_DIR}"
chmod 700 "${STATE_DIR}"

log() {
  local msg="[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] [health-check] $*"
  printf '%s\n' "${msg}"
  command -v logger >/dev/null 2>&1 && logger -t vitalcare-health -- "$*" || true
}

send_alert() {
  local key="$1"
  local message="$2"
  local cooldown_file="${STATE_DIR}/alert_${key}.last"
  local last_sent=0

  if [[ -f "${cooldown_file}" ]]; then
    last_sent="$(cat "${cooldown_file}" 2>/dev/null || echo 0)"
  fi

  if [[ "${last_sent}" =~ ^[0-9]+$ ]] && (( NOW_EPOCH - last_sent < ALERT_COOLDOWN_SECONDS )); then
    log "SUPPRESSED (${key} in cooldown): ${message}"
    return 0
  fi

  log "ALERT (${key}): ${message}"
  if [[ -n "${TELEGRAM_BOT_TOKEN:-}" && -n "${TELEGRAM_CHAT_ID:-}" ]]; then
    if curl -fsS --max-time 10 \
      -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=[VitalCare ${HOST_TAG}] ${message}" >/dev/null; then
      printf '%s\n' "${NOW_EPOCH}" > "${cooldown_file}"
    else
      log "WARNING: Failed to deliver Telegram alert for '${key}'."
    fi
  else
    # Record cooldown locally so logs aren't noisy either if Telegram is unset.
    printf '%s\n' "${NOW_EPOCH}" > "${cooldown_file}"
  fi
}

clear_alert_cooldown() {
  local key="$1"
  rm -f "${STATE_DIR}/alert_${key}.last"
}

check_api_ready() {
  local http_code
  http_code="$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' "${API_READY_URL}" || echo "000")"
  if [[ "${http_code}" != "200" ]]; then
    send_alert "api_ready" "🚨 API /ready check failed (HTTP ${http_code}) at ${API_READY_URL}."
  else
    clear_alert_cooldown "api_ready"
  fi
}

check_ram() {
  local avail_kb avail_mb streak_file first_seen streak_age
  avail_kb="$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
  avail_mb=$((avail_kb / 1024))
  streak_file="${STATE_DIR}/low_ram_streak_since"

  if (( avail_mb < MIN_AVAIL_RAM_MB )); then
    if [[ ! -f "${streak_file}" ]]; then
      printf '%s\n' "${NOW_EPOCH}" > "${streak_file}"
      first_seen="${NOW_EPOCH}"
    else
      first_seen="$(cat "${streak_file}" 2>/dev/null || echo "${NOW_EPOCH}")"
      [[ "${first_seen}" =~ ^[0-9]+$ ]] || first_seen="${NOW_EPOCH}"
    fi
    streak_age=$((NOW_EPOCH - first_seen))

    if (( streak_age >= RAM_STREAK_SECONDS )); then
      local streak_days=$((streak_age / 86400))
      send_alert "ram_upgrade_trigger" "🚨 UPGRADE TRIGGER: Available RAM < ${MIN_AVAIL_RAM_MB} MB for ${streak_days}+ days (current: ${avail_mb} MB). Execute Month-10 upgrade checklist now!"
    else
      local streak_hours=$((streak_age / 3600))
      send_alert "ram_low" "⚠️ Low available RAM: ${avail_mb} MB (< ${MIN_AVAIL_RAM_MB} MB threshold; streak: ${streak_hours}h / 72h)."
    fi
  else
    if [[ -f "${streak_file}" ]]; then
      log "RAM recovered (${avail_mb} MB); resetting 3-day low-RAM streak."
      rm -f "${streak_file}"
    fi
    clear_alert_cooldown "ram_low"
    clear_alert_cooldown "ram_upgrade_trigger"
  fi
}

check_disk() {
  local disk_pct
  disk_pct="$(df -P / | awk 'NR==2 {sub(/%/, "", $5); print $5}')"
  if [[ "${disk_pct}" =~ ^[0-9]+$ ]] && (( disk_pct > MAX_DISK_PCT )); then
    send_alert "disk_high" "⚠️ Root disk usage high: ${disk_pct}% (> ${MAX_DISK_PCT}% threshold)."
  else
    clear_alert_cooldown "disk_high"
  fi
}

check_db_size() {
  local db_bytes=""
  if [[ "${EUID}" -eq 0 && -z "${PGHOST:-}" ]]; then
    db_bytes="$(runuser -u postgres -- psql -tAq -c "SELECT pg_database_size('${PG_DB}');" 2>/dev/null || echo "")"
  else
    db_bytes="$(psql -tAq -c "SELECT pg_database_size('${PG_DB}');" 2>/dev/null || echo "")"
  fi

  if [[ ! "${db_bytes}" =~ ^[0-9]+$ ]]; then
    send_alert "db_size_query" "🚨 Unable to query pg_database_size('${PG_DB}'). Check PostgreSQL service."
    return 0
  fi
  clear_alert_cooldown "db_size_query"

  if (( db_bytes >= DB_WARN_BYTES )); then
    local db_mb=$((db_bytes / 1048576))
    send_alert "db_upgrade_warning" "⚠️ UPGRADE WARNING: Database '${PG_DB}' size is ${db_mb} MB (>= 400 MB threshold). Plan VM/storage upgrade."
  else
    clear_alert_cooldown "db_upgrade_warning"
  fi
}

check_backup_freshness() {
  if [[ ! -s "${BACKUP_TS_FILE}" ]]; then
    send_alert "backup_missing" "🚨 Backup timestamp file missing or empty: ${BACKUP_TS_FILE}."
    return 0
  fi

  local ts_raw ts_epoch age_s age_h
  ts_raw="$(head -n 1 "${BACKUP_TS_FILE}" | tr -d '[:space:]')"
  ts_epoch="$(date -u -d "${ts_raw}" +%s 2>/dev/null || echo 0)"
  if (( ts_epoch == 0 )); then
    send_alert "backup_parse" "🚨 Could not parse backup timestamp '${ts_raw}' in ${BACKUP_TS_FILE}."
    return 0
  fi

  age_s=$((NOW_EPOCH - ts_epoch))
  if (( age_s > MAX_BACKUP_AGE_SECONDS )); then
    age_h=$((age_s / 3600))
    send_alert "backup_stale" "🚨 Encrypted backup is stale: last success ${age_h}h ago (${ts_raw} > 26h limit)."
  else
    clear_alert_cooldown "backup_missing"
    clear_alert_cooldown "backup_parse"
    clear_alert_cooldown "backup_stale"
  fi
}

main() {
  check_api_ready
  check_ram
  check_disk
  check_db_size
  check_backup_freshness
}

main "$@"
