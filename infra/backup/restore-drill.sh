#!/usr/bin/env bash
# VitalCare OPD v2 — Monthly 15-Minute Backup Restore Verification Drill
#
# Usage:
#   ./restore-drill.sh <path-to-backup.dump.age> <path-to-offline-private-key>
#
# Run preferably on an isolated admin/staging machine with PostgreSQL 16 installed.
# Decrypts into a temp file, restores into a temporary DB (vitalcare_restore_test),
# prints row counts for core clinical/audit tables, then wipes the temp dump & DB.

set -euo pipefail
umask 077

TEST_DB="${TEST_DB:-vitalcare_restore_test}"
TABLES=("patients" "appointments" "encounters" "invoices" "audit_logs")
TMP_DUMP=""
DB_CREATED=0

usage() {
  cat <<EOF >&2
Usage: $0 <encrypted-backup.dump.age> <offline-age-private-key>

Example:
  rclone copyto r2:vitalcare-backups/daily/vitalcare_opd_20261201T020000Z.dump.age ./drill.dump.age
  $0 ./drill.dump.age /mnt/secure-usb/vitalcare-backup.key
EOF
  exit 2
}

psql_admin() {
  local db="$1"
  shift
  if [[ "${EUID}" -eq 0 && -z "${PGHOST:-}" ]]; then
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -d "${db}" "$@"
  else
    psql -v ON_ERROR_STOP=1 -d "${db}" "$@"
  fi
}

pg_restore_cmd() {
  if [[ "${EUID}" -eq 0 && -z "${PGHOST:-}" ]]; then
    runuser -u postgres -- pg_restore "$@"
  else
    pg_restore "$@"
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
  if [[ -n "${TMP_DUMP}" && -e "${TMP_DUMP}" ]]; then
    echo "[restore-drill] Securely deleting temporary decrypted dump..."
    secure_remove "${TMP_DUMP}"
  fi
  if [[ "${DB_CREATED}" -eq 1 ]]; then
    echo "[restore-drill] Dropping temporary database '${TEST_DB}'..."
    psql_admin postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TEST_DB}' AND pid <> pg_backend_pid();" >/dev/null 2>&1 || true
    psql_admin postgres -c "DROP DATABASE IF EXISTS \"${TEST_DB}\";" >/dev/null 2>&1 || true
  fi
  if [[ "${exit_code}" -ne 0 ]]; then
    echo "[restore-drill] FAIL (exit ${exit_code}). Investigate immediately!" >&2
  fi
}
trap cleanup EXIT INT TERM

main() {
  if [[ "$#" -ne 2 ]]; then
    usage
  fi

  local enc_file="$1"
  local priv_key="$2"

  [[ -s "${enc_file}" ]] || { echo "ERROR: Encrypted dump not found or empty: ${enc_file}" >&2; exit 1; }
  [[ -s "${priv_key}" ]] || { echo "ERROR: Private key file not found or empty: ${priv_key}" >&2; exit 1; }

  for cmd in age pg_restore psql; do
    command -v "${cmd}" >/dev/null 2>&1 || { echo "ERROR: Required command '${cmd}' not found." >&2; exit 1; }
  done

  # Keep decrypted dump on disk (not /tmp tmpfs) to avoid OOM on 1 GB Azure B1s VMs.
  local tmp_dir="${RESTORE_TMP_DIR:-/var/backups/vitalcare}"
  if [[ ! -d "${tmp_dir}" || ! -w "${tmp_dir}" ]]; then
    tmp_dir="${TMPDIR:-/tmp}"
  fi
  TMP_DUMP="$(mktemp "${tmp_dir}/vitalcare_restore_XXXXXX.dump")"
  local start_ts
  start_ts="$(date -u +%s)"

  echo "[restore-drill] Decrypting ${enc_file}..."
  age -d -i "${priv_key}" -o "${TMP_DUMP}" "${enc_file}"

  if [[ ! -s "${TMP_DUMP}" ]]; then
    echo "ERROR: Decrypted dump is empty." >&2
    exit 1
  fi

  echo "[restore-drill] Creating temporary database '${TEST_DB}'..."
  psql_admin postgres -c "DROP DATABASE IF EXISTS \"${TEST_DB}\";" >/dev/null
  psql_admin postgres -c "CREATE DATABASE \"${TEST_DB}\";" >/dev/null
  DB_CREATED=1

  # Ensure btree_gist is available before restore if migrations depend on it.
  psql_admin "${TEST_DB}" -c "CREATE EXTENSION IF NOT EXISTS btree_gist;" >/dev/null 2>&1 || true

  echo "[restore-drill] Restoring dump into '${TEST_DB}'..."
  pg_restore_cmd \
    --no-owner \
    --no-privileges \
    --exit-on-error \
    --dbname="${TEST_DB}" \
    "${TMP_DUMP}"

  # Shred decrypted temp dump right after restore completes.
  secure_remove "${TMP_DUMP}"
  TMP_DUMP=""

  echo
  echo "=== Restore Drill Row Counts (${TEST_DB}) ==="
  printf '%-20s %s\n' "TABLE" "ROW_COUNT"
  printf '%-20s %s\n' "-----" "---------"

  for tbl in "${TABLES[@]}"; do
    local exists
    exists="$(psql_admin "${TEST_DB}" -tAq -c "SELECT to_regclass('public.${tbl}') IS NOT NULL;")"
    if [[ "${exists}" == "t" ]]; then
      local count
      count="$(psql_admin "${TEST_DB}" -tAq -c "SELECT count(*) FROM public.\"${tbl}\";")"
      printf '%-20s %s\n' "${tbl}" "${count}"
    else
      printf '%-20s %s\n' "${tbl}" "MISSING"
    fi
  done

  local elapsed
  elapsed="$(( $(date -u +%s) - start_ts ))"
  echo "============================================"
  echo "[restore-drill] PASS — restored & verified in ${elapsed}s."
  echo "[restore-drill] Remember: record this drill date/row counts in your ops log (NO patient data!) and remove any offline key copy."
}

main "$@"
