# VitalCare OPD v2 — Hospital Operations Runbook

> **🚨 Emergency Helpline Notice:** VitalCare OPD is an outpatient scheduling, billing, and records tool — **NOT** an emergency dispatch system. For life-threatening emergencies, call **108** (Ambulance) or **112** (National Emergency Response) immediately.

> **🔒 Hard Data-Safety Rule:** **NEVER** upload PHI, database dumps (even encrypted `.age` files), `.env` files, or `age` private keys to **GitHub Gists, Git repositories, WhatsApp, Slack, or email**. Encrypted backups belong **only** in the private Cloudflare R2 bucket `vitalcare-backups`.

---

## 1. Initial Azure B1s + Cloudflare Setup Order

1. **Provision Azure VM:** Azure for Students → Ubuntu **24.04 LTS**, size **B1s** (1 vCPU, 1 GB RAM), region **Central India**.
2. **Harden VM:** Copy `infra/` to the VM and run `sudo bash infra/azure/provision-b1s.sh` (creates 2 GB swapfile, `systemd-oomd`, PostgreSQL 16 tuned for 1 GB RAM, `vitalcare` user, UFW **0 inbound ports**).
3. **Azure NSG Check:** Verify **0 public inbound rules** (no 22, 80, 443, or 5432). Keep **Azure Serial Console** enabled for break-glass recovery.
4. **PostgreSQL Setup:** Create `vitalcare_app` role, `vitalcare_opd` database, and run `CREATE EXTENSION IF NOT EXISTS btree_gist;`.
5. **Secrets:** Populate `/etc/vitalcare/api.env` and optional `/etc/vitalcare/monitor.env` (`chmod 600`, root-owned).
6. **Cloudflare Tunnel + Access:** Install `cloudflared`, copy [tunnel-config.yml.example](./cloudflare/tunnel-config.yml.example) to `/etc/cloudflared/config.yml`, route `api.yourhospital.in -> http://127.0.0.1:4000`, and gate `ssh.yourhospital.in -> ssh://127.0.0.1:22` behind **Cloudflare Access Email OTP**.
7. **Offline Backup Keypair:** On an offline admin laptop run `age-keygen -o vitalcare-backup.key`. Store the **private key** in 2 offline places (password manager + safe USB). Copy **only the public key** (`age1...`) to `/etc/vitalcare/backup.pub`.
8. **R2 Backup Remote:** Create private R2 bucket `vitalcare-backups` with a bucket-scoped token. Run `sudo rclone config` and add remote `r2`.
9. **Deploy & Start:** Deploy built release to `/opt/vitalcare`, run DB migrations, `sudo systemctl enable --now vitalcare-api.service`, verify `curl -sf http://127.0.0.1:4000/ready`.
10. **Cron Jobs (root `crontab -e`):**
    ```cron
    0 2 * * *    /opt/vitalcare/infra/backup/backup-pg.sh >> /var/log/vitalcare/backup.log 2>&1
    */5 * * * *  /opt/vitalcare/infra/monitor/health-check.sh >> /var/log/vitalcare/health.log 2>&1
    ```

---

## 2. Backups & Monthly 15-Minute Restore Drill

- **Daily:** `02:00 UTC` (`07:30 AM IST`) — `pg_dump --format=custom` → `age -R` encrypt → shred raw dump → R2 `daily/`. Prunes `>30` daily & `>12` monthly; Telegram alert at `>= 7 GB` R2 usage.
- **Health:** `health-check.sh` alerts if `/var/backups/vitalcare/last_success.timestamp` is missing or `>26 hours` old.
- **Monthly Drill Checklist (1st Sunday, 15 min, isolated laptop/staging VM):**
  1. Download latest archive:
     `rclone copyto r2:vitalcare-backups/daily/<latest>.dump.age ./drill.dump.age`
  2. Run drill with offline key:
     `bash infra/backup/restore-drill.sh ./drill.dump.age /path/to/offline/vitalcare-backup.key`
  3. Confirm `PASS` and sane row counts for `patients`, `appointments`, `encounters`, `invoices`, `audit_logs`.
  4. Confirm temp dump and `vitalcare_restore_test` DB are gone; delete `./drill.dump.age`.
  5. Log **only** date, duration, and table counts in the hospital ops register (**zero patient data**).

---

## 3. Broadband-Down SOP (Mobile Hotspot + Printed Manifest)

1. **Every day at 08:30 AM IST:** Front desk prints the **Today's OPD Manifest** (appointments, time slots, doctor, token #, contact) and stores it in the reception binder (shred at end of day after reconciliation).
2. **If clinic broadband drops:**
   - Switch reception PC/tablet to the designated **hospital 4G/5G Mobile Hotspot** (SIM backup from a second telecom provider).
   - Confirm API reachability via `https://api.yourhospital.in/ready`.
3. **If mobile network is also down:**
   - Continue patient check-in and queue tokens using the **8:30 AM Printed Manifest**.
   - Issue handwritten receipt slips numbered sequentially; mark walk-ins on the blank sheet at the back.
   - Reconcile check-ins, encounters, and cash/UPI receipts into VitalCare immediately once connectivity returns.

---

## 4. Staff Leaving / Compromised Account Revocation

Perform **within 15 minutes** of departure or suspected compromise:

1. **Disable user** immediately in VitalCare Admin Settings (never delete historical user rows — audit logs rely on them).
2. **Revoke active sessions** (logout/invalidate session tokens for that user; if system-wide compromise is suspected, rotate `SESSION_SECRET` in `/etc/vitalcare/api.env` and `sudo systemctl restart vitalcare-api`).
3. **IT/Admin departure:** Remove email from **Cloudflare Access** Email OTP allowlist, rotate `DATABASE_URL` password, rotate R2 API token, and rotate SSH/Azure credentials.
4. **Audit review:** Filter `audit_logs` for the user over the past 30 days (exports, billing edits, patient lookups). Document findings in the incident register.

---

## 5. Hard Month-10 Azure Student Exit / Upgrade Checklist

> **Trigger ANY ONE of these → upgrade immediately (do not wait for credit expiry!):**
> - **Calendar:** Month **10** of Azure for Students subscription (~60 days before 12-month expiry).
> - **RAM:** `health-check.sh` fires 3-day low-RAM streak alert (`MemAvailable < 150 MB` for `72h+`).
> - **Database:** `vitalcare_opd` reaches **`>= 400 MB`** or R2 bucket reaches **`>= 7 GB`**.

**Target Paid Upgrade Options (India / low-latency):**

| Provider | Tier | Specs | Notes |
| --- | --- | --- | --- |
| **Azure Paid** | `B2s` (Central India) | 2 vCPU, 4 GB RAM | Zero data-residency change; smooth in-place resize |
| **DigitalOcean** | `BLR1` Basic | 2 vCPU, 2–4 GB RAM | Bangalore datacenter; predictable INR/USD billing |
| **Hetzner** | `CX22` (EU/SG) | 2 vCPU, 4 GB RAM | Lowest cost; verify India latency & DPDP policy first |

**Migration Steps:**
1. Provision new VM with Ubuntu 24.04, PostgreSQL 16 (retune `shared_buffers` for 2–4 GB RAM), Node LTS, UFW 0 inbound, and `cloudflared`.
2. Take a fresh encrypted backup via `backup-pg.sh`, verify via `restore-drill.sh` on the new VM.
3. Announce 15-minute maintenance window (off-peak, e.g., Sunday 22:00 IST).
4. Stop `vitalcare-api` on old VM → final `backup-pg.sh` → restore to new VM → start `vitalcare-api` → verify `/ready`.
5. Point Cloudflare Tunnel connector to the new VM (zero DNS propagation delay).
6. Run smoke checks (login, patient search, appointment booking, invoice print).
7. Monitor for 7 days, then wipe disk and decommission the old Azure B1s VM.
