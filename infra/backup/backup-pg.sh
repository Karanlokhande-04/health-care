#!/usr/bin/env bash
# VitalCare OPD v2 — Daily Encrypted PostgreSQL Backup to Cloudflare R2
# Runs via root cron (recommended: 0 2 * * * UTC -> 07:30 AM IST, before morning OPD rush).
#
# Security model:
#   - ONLY the age PUBLIC key (/etc/vitalcare/backup.pub) lives on the VM.
#   - The age PRIVATE key stays OFFLINE on admin hardware — compromised VM cannot decrypt old backups.
#   - Unencrypted temp dumps are deleted immediately after encryption and on any trap/error.
#   - NEVER upload backups or keys to GitHub Gists, repos, email, or WhatsApp.

set -euo pipefail
umask 077

# Load optional alert configuration (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID)
MONITOR_ENV="${MONITOR_ENV:-/etc/vitalcare/monitor.env}"
if [[ -r "${MONITOR_ENV}" ]]; then
  # shellcheck disable=SC1090
  source "${MONITOR_ENV}"
fi

PG_DB="${PG_DB:-vitalcare_opd}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/vitalcare}"
AGE_PUBKEY_FILE="${AGE_PUBKEY_FILE:-/etc/vitalcare/backup.pub}"
RCLONE_REMOTE="${RCLONE_REMOTE:-r2:vitalcare-backups}"
DAILY_RETENTION_DAYS="${DAILY_RETENTION_DAYS:-30}"
MONTHLY_RETENTION_COUNT="${MONTHLY_RETENTION_COUNT:-12}"
R2_WARN_BYTES="${R2_WARN_BYTES:-7516192768}" # 7 GB (70% of 10 GB R2 free tier)
LAST_SUCCESS_FILE="${BACKUP_DIR}/last_success.timestamp"

TIMESTAMP="$(date -u +'%Y%m%dT%H%M%SZ')"
DAY_OF_MONTH="$(date -u +'%d')"
MONTH_STAMP="$(date -u +'%Y%m')"
TMP_DIR=""
RAW_DUMP=""
ENC_DUMP=""

log() {
  local msg="[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] [backup-pg] $*"
  printf '%s\n' "${msg}"
  command -v logger >/dev/null 2>&1 && logger -t vitalcare-backup -- "$*" || true
}

send_telegram() {
  local text="$1"
  if [[ -n "${TELEGRAM_BOT_TOKEN:-}" && -n "${TELEGRAM_CHAT_ID:-}" ]]; then
    curl -fsS --max-time 10 \
      -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=${text}" >/dev/null || true
  fi
}

secure_remove() {
  local target="$1"
  [[ -n "${target}" && -e "${target}" ]] || return 0
  if command -v shred >/dev/null 2>&1; then
    shred -u -z "${target}" 2>/dev/null || rm -f "${target}"
  else
    rm -f "${target}"
  fi
}

cleanup() {
  local exit_code=$?
  # Always wipe any unencrypted dump immediately.
  if [[ -n "${RAW_DUMP}" && -e "${RAW_DUMP}" ]]; then
    secure_remove "${RAW_DUMP}"
  fi
  if [[ -n "${ENC_DUMP}" && -e "${ENC_DUMP}" ]]; then
    rm -f "${ENC_DUMP}"
  fi
  if [[ -n "${TMP_DIR}" && -d "${TMP_DIR}" ]]; then
    rm -rf "${TMP_DIR}"
  fi
  if [[ "${exit_code}" -ne 0 ]]; then
    log "ERROR: Backup failed with exit code ${exit_code}."
    send_telegram "🚨 [VitalCare Backup FAILED] DB=${PG_DB} host=$(hostname) time=${TIMESTAMP} exit=${exit_code}. Check /var/log/vitalcare/backup.log"
  fi
}
trap cleanup EXIT INT TERM

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    log "ERROR: Required command '$1' not found."
    exit 1
  }
}

main() {
  require_cmd pg_dump
  require_cmd age
  require_cmd rclone
  require_cmd jq

  mkdir -p "${BACKUP_DIR}"
  chmod 700 "${BACKUP_DIR}"

  if [[ ! -s "${AGE_PUBKEY_FILE}" ]]; then
    log "ERROR: age public key not found or empty at ${AGE_PUBKEY_FILE}."
    exit 1
  fi

  # Safety check: refuse to proceed if a private key was mistakenly placed on the VM.
  if grep -q "AGE-SECRET-KEY-" "${AGE_PUBKEY_FILE}"; then
    log "ERROR: ${AGE_PUBKEY_FILE} contains an AGE PRIVATE KEY! Remove it immediately and place ONLY the public key (age1...) on the VM."
    exit 1
  fi

  TMP_DIR="$(mktemp -d "${BACKUP_DIR}/.tmp.XXXXXX")"
  RAW_DUMP="${TMP_DIR}/${PG_DB}_${TIMESTAMP}.dump"
  ENC_DUMP="${TMP_DIR}/${PG_DB}_${TIMESTAMP}.dump.age"

  log "Starting pg_dump for database '${PG_DB}'..."
  if [[ "${EUID}" -eq 0 && -z "${PGHOST:-}" ]]; then
    runuser -u postgres -- pg_dump --format=custom --no-owner --no-privileges "${PG_DB}" > "${RAW_DUMP}"
  else
    pg_dump --format=custom --no-owner --no-privileges "${PG_DB}" > "${RAW_DUMP}"
  fi

  if [[ ! -s "${RAW_DUMP}" ]]; then
    log "ERROR: pg_dump produced an empty file."
    exit 1
  fi

  log "Encrypting dump with age public key (${AGE_PUBKEY_FILE})..."
  age -R "${AGE_PUBKEY_FILE}" -o "${ENC_DUMP}" "${RAW_DUMP}"

  # Immediately destroy unencrypted temp dump before network upload begins.
  secure_remove "${RAW_DUMP}"
  RAW_DUMP=""

  if [[ ! -s "${ENC_DUMP}" ]]; then
    log "ERROR: age encryption produced an empty file."
    exit 1
  fi

  local enc_bytes
  enc_bytes="$(stat -c '%s' "${ENC_DUMP}" 2>/dev/null || wc -c < "${ENC_DUMP}")"
  local daily_dest="${RCLONE_REMOTE}/daily/${PG_DB}_${TIMESTAMP}.dump.age"

  log "Uploading encrypted backup (${enc_bytes} bytes) to ${daily_dest}..."
  rclone copyto "${ENC_DUMP}" "${daily_dest}" --retries 3 --low-level-retries 5

  # On the 1st of each month (UTC), retain a monthly snapshot copy.
  if [[ "${DAY_OF_MONTH}" == "01" ]]; then
    local monthly_dest="${RCLONE_REMOTE}/monthly/${PG_DB}_${MONTH_STAMP}.dump.age"
    log "1st of month detected — copying snapshot to ${monthly_dest}..."
    rclone copyto "${daily_dest}" "${monthly_dest}" --retries 3
  fi

  # Prune daily backups older than DAILY_RETENTION_DAYS (default: 30 days).
  log "Pruning daily backups older than ${DAILY_RETENTION_DAYS} days..."
  rclone delete "${RCLONE_REMOTE}/daily" --min-age "${DAILY_RETENTION_DAYS}d" --rmdirs=false || true

  # Prune monthly backups keeping the newest MONTHLY_RETENTION_COUNT (default: 12).
  log "Pruning monthly backups beyond newest ${MONTHLY_RETENTION_COUNT}..."
  local monthly_files
  monthly_files="$(rclone lsf --files-only "${RCLONE_REMOTE}/monthly" 2>/dev/null | sort -r || true)"
  if [[ -n "${monthly_files}" ]]; then
    local idx=0
    while IFS= read -r fname; do
      [[ -z "${fname}" ]] && continue
      idx=$((idx + 1))
      if [[ "${idx}" -gt "${MONTHLY_RETENTION_COUNT}" ]]; then
        log "Deleting old monthly backup: ${fname}"
        rclone deletefile "${RCLONE_REMOTE}/monthly/${fname}" || true
      fi
    done <<< "${monthly_files}"
  fi

  # Check total R2 bucket usage and alert at >= 7 GB (70% of 10 GB free tier).
  local bucket_bytes
  bucket_bytes="$(rclone size --json "${RCLONE_REMOTE}" 2>/dev/null | jq -r '.bytes // 0' || echo 0)"
  if [[ "${bucket_bytes}" =~ ^[0-9]+$ && "${bucket_bytes}" -ge "${R2_WARN_BYTES}" ]]; then
    local bucket_gb
    bucket_gb="$(awk -v b="${bucket_bytes}" 'BEGIN { printf "%.2f", b / 1073741824 }')"
    log "WARNING: R2 bucket usage is ${bucket_gb} GB (>= 7 GB free-tier threshold!)."
    send_telegram "⚠️ [VitalCare R2 Quota Warning] ${RCLONE_REMOTE} is at ${bucket_gb} GB (70%+ of 10 GB free tier). Review retention or upgrade storage plan."
  else
    log "R2 bucket usage: ${bucket_bytes} bytes (threshold: ${R2_WARN_BYTES} bytes)."
  fi

  # Atomically write last_success.timestamp for health-check.sh.
  local ts_tmp="${BACKUP_DIR}/.last_success.timestamp.tmp"
  date -u +'%Y-%m-%dT%H:%M:%SZ' > "${ts_tmp}"
  chmod 600 "${ts_tmp}"
  mv "${ts_tmp}" "${LAST_SUCCESS_FILE}"

  log "Backup succeeded cleanly: ${daily_dest}"
}

main "$@"
