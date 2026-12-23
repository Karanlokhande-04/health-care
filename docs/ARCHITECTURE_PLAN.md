# VitalCare OPD v2 — Master Architecture & Real-World Operations Plan

> Status: **LOCKED FOR PHASE 0** (planning complete; agreed between Antigravity and `fcc-claude`)
> Target repo: `https://github.com/Karanlokhande-04/health-care.git`
> Branch layout:
> - `main` (`41b5bd7`, tagged `legacy-static`) — original static HTML site
> - `prototype/v1-react` (`69942d2`) — archived React v1 prototype (preserved for reference)
> - `feat/opd-v2` — clean from-scratch commercial OPD rebuild

---

## 1. Product Philosophy (Operations-First, Zero Fluff)
- Built for **daily real-world use in an individual Indian hospital**, not a marketing brochure.
- Priorities in strict order:
  1. **Data safety & auditability** (zero silent overwrites, zero PHI leaks, verified backups).
  2. **Zero state mismatch** (one PostgreSQL source of truth; no `localStorage` data splits).
  3. **Speed & clarity** (walk-in registration ≤ 15s, keyboard-first, tabular numbers, crisp `@media print`).
  4. **Quick unambiguous feedback** (< 100ms button/UI state, structured field errors, offline/connection banner, idempotency).
  5. **Minimal visual noise** (neutral clinical palette, strict semantic status colors only, zero decorative animations).

---

## 2. Locked-In Decisions

| Decision | Choice |
| --- | --- |
| **Country / Legal** | **India** — INR (`₹`), `Asia/Kolkata` (IST display, UTC stored), `+91` phones, **DPDP Act 2023**, **Telemedicine Practice Guidelines 2020** |
| **Operating Model** | **Single individual hospital** per deployment (config-driven clinic profile so each hospital gets its own isolated instance) |
| **Cash Budget** | **₹0 – ₹70/month** now (max ceiling ₹100–₹200/mo until hospital pays AMC) |
| **Primary Hosting** | **Azure for Students Linux VM** (Ubuntu 24.04, `B1s`, Central India, 1 GB RAM + 2 GB swap) running **PostgreSQL 16 + Fastify/TS API** as lightweight `systemd` services (lower RAM overhead than Docker on 1 GB) |
| **Edge / Frontend / Storage** | **Cloudflare** (GitHub Student Pack): **Pages** (frontend, commercial-friendly), **Zero Trust Tunnel** (`cloudflared`, **0 inbound ports** on Azure NSG), **R2** (private bucket, 10 GB free, ₹0 egress) |
| **Domain** | `.in` domain (~₹500–₹800/yr ≈ ₹45–₹70/mo) on Cloudflare DNS |
| **Emergency Care** | **No fake/simulated dispatch** — real hospital ER number + **`108` / `112`** hotline only |
| **Messaging (₹0)** | **`wa.me/91XXXXXXXXXX?text=...`** 1-click WhatsApp links (avoids ₹5,900+ TRAI DLT SMS costs in v1) + Resend/Brevo free email for staff alerts |
| **Billing (₹0 fee)** | Cash + Hospital UPI QR (manual UTR reference) + Card machine recorded in append-only billing ledger |

---

## 3. Data Safety & Security Rules (Non-Negotiable)

1. **PostgreSQL tuned for B1s (1 GB RAM):**
   - `shared_buffers=128MB`, `work_mem=4MB`, `maintenance_work_mem=32MB`, `max_connections=50`
   - 2 GB swap file + `systemd-oomd` enabled
   - Node API capped with `--max-old-space-size=256`
   - Postgres bound to `127.0.0.1:5432` **only** (never exposed to public internet)
2. **Zero Open Inbound Ports:**
   - Azure NSG denies all inbound traffic (no public port 22, 80, 443, or 5432).
   - All web & admin traffic enters via **Cloudflare Zero Trust Tunnel** (`cloudflared`), with Cloudflare Access (email OTP) guarding SSH/admin endpoints.
3. **3-2-1 Encrypted Backups (No GitHub Gists!):**
   - Daily compressed `pg_dump --format=custom --no-owner --no-privileges`, encrypted with **`age` / `gpg`** (private decryption key kept **offline** by owner, never on VM).
   - Retention on **Cloudflare R2** free tier (10 GB): **30 daily dumps + 12 monthly snapshots** (alert at **7 GB / 10 GB**).
   - **2nd off-site copy:** encrypted weekly copy to **Backblaze B2 (10 GB free)** or **encrypted offline USB** rotated by hospital owner.
   - **Monthly 15-min restore drill** into a clean local Postgres DB verifying row counts & sample receipt.
   - *Never store patient PHI (even encrypted) in GitHub repos or Gists.*
4. **Encryption & Auth:**
   - Azure Managed Disk encryption (AES-256 at rest) + TLS 1.3 via Cloudflare (in transit).
   - Passwords hashed with **Argon2id**.
   - Sessions stored server-side via **HttpOnly, Secure, SameSite=Lax** cookies + CSRF protection (no JWTs or passwords in `localStorage`).
   - TOTP MFA required for `ADMIN` and `DOCTOR`.
   - **15-minute idle auto-lock** + fast user switching for shared reception PCs; individual login per staff (1-click deactivate immediately kills sessions).
5. **Zero PHI Leakage:**
   - **No Service Worker caching** of `/api/` or `/auth/` responses.
   - No patient names, phones, emails, diagnoses, or tokens in URLs, `localStorage`, analytics, or error stack traces.
   - Only public marketing/clinic pages inside `sitemap.xml`; authenticated routes marked `noindex` + `robots.txt` disallow.
   - `Cache-Control: no-store` on all authenticated API responses.
6. **Immutable Clinical & Financial Records:**
   - `audit_logs` table is **append-only** (app DB user has `INSERT` + `SELECT` only — no `UPDATE`/`DELETE`).
   - Signed prescriptions are **locked**; corrections create **versioned addenda**.
   - Paid receipts can **never be deleted**; use **Void / Refund** with mandatory reason + sequential unbroken receipt numbers.
7. **Lightweight Monitoring (No Heavy Agents on 1 GB RAM):**
   - Simple cron health script checking available RAM, disk %, `pg_database_size`, and last backup timestamp → **Telegram/Email alert**.
   - **UptimeRobot Free** pinging `/health` every 5 min.

---

## 4. Real-World Indian Hospital Scenarios (Must Pass Before Pilot)

### Patient Registration & Identity
- Unique auto-generated **`UHID` (`HOSP-000123`)** primary ID — **multiple family members allowed under 1 `+91` phone**.
- Email is **optional**; DOB *or* approximate age accepted.
- Live duplicate-warning alert on phone/name before saving.
- 1-click **Unknown / Emergency Registration** (`UNK-2026-001`) editable later.
- Sticky **3-identifier header** on clinician screens: **Name + Age/Sex + UHID + Phone last 4**.

### Queue, Booking & Schedule Chaos
- Unified **Token Queue per Doctor per Day** (`Walk-In` / `Booked` / `Follow-Up` / `Priority`).
- Priority bump (Elderly / Pregnant / Emergency) with reason logged.
- **Race-safe booking:** Postgres transaction + `EXCLUDE` / partial unique constraint → simultaneous double-booking returns `409 SLOT_TAKEN` with next free slot.
- Doctor delay / sudden leave bulk-notify list with 1-click `wa.me` links.
- **`Hold / Missed`** token re-queue without duplicate billing.
- Automatic **Free / Reduced Follow-Up Eligible** indicator within doctor's follow-up window.
- Internal referral / add token under same UHID.

### Doctor OPD Desk & Prescriptions
- Three explicit allergy states: **`Unverified` (amber)**, **`NKDA`**, **`Allergic` (sticky red banner)**.
- Vitals with **critical red flags** (e.g., BP `190/120`, SpO2 `86%`, Temp `104°F`).
- Per-doctor quick medicine chips & note templates (`Morning/Afternoon/Night`, Before/After Food, days).
- **`Save Draft` → `Sign & Lock` → Print**; edits after lock require a **Versioned Addendum** labeled *"Revised"*.
- Clean **`@media print` A4/A5 Prescription** containing **Doctor Name, Qualification, State Medical Council / NMC Reg. No., Clinic Address, Timestamp, Signature Line**.
- Private R2 attachment upload for old paper reports/lab PDFs (presigned URLs + mime/size validation).

### Billing, Cash Counter & Shift Handover
- Split payments per receipt (`Cash` + `UPI + UTR Ref` + `Card`).
- Role-capped discounts with mandatory reason.
- States: `Unpaid` / `Partial` / `Paid` / `Refunded` / `Waived`.
- Sequential gapless receipt numbering (`RCP-2026-0001...`); **no `DELETE` endpoint for paid receipts**.
- Reprints clearly marked **`DUPLICATE COPY`** (logged in audit trail).
- Printable **End-of-Day Cash Drawer Report** per receptionist/shift.

### Power, Network & Human-Mistake Resilience
- Hotspot backup SOP + **printable morning OPD manifest** every day at 8:30 AM (handles hospital broadband drops).
- Draft auto-save + ACID Postgres transactions + `Idempotency-Key` header on all mutating POSTs (stops double-click duplicate tokens/receipts).
- Server clock is sole source of truth (UTC in DB, IST in UI).

---

## 5. Known Failures Specific to `v1` Prototype (Do Not Repeat)
1. Split-brain state (`ClinicContext` localStorage vs `PortalPage` React Query returning empty mocks).
2. Phantom dependencies (`@tanstack/react-query` missing from `package.json`).
3. Broken `npm run typecheck` (`tsc --noEmit` checked 0 files; must use `tsc -b --noEmit`).
4. `<ReactQueryDevtools />` shipped unconditionally.
5. Unauthenticated `ws://localhost:8080/ws` auto-reconnect loop.
6. Plaintext passwords in `localStorage` & client-generated OTPs.
7. `public/sw.js` caching `/api/` and `/auth/` responses.
8. Raw `componentStack` shown to users in `ErrorBoundary`.
9. Fake ambulance dispatch, fake vitals charts, and `/portal` + `/login` listed in `sitemap.xml`.

---

## 6. Module Cutline

### v1 MUST Build
1. Hospital settings, departments, doctors (with NMC Reg. No.), fees, RBAC (`ADMIN`, `RECEPTION`, `DOCTOR`).
2. Phone-first UHID patient registry (family grouping, duplicate warning, emergency unknown).
3. Unified OPD token queue & walk-in/appointment booking (≤ 15s keyboard flow, race-safe slots, `wa.me` links, printable manifest).
4. Doctor OPD console (3-ID banner, allergy state, vitals + alerts, favorite Rx chips, Sign & Lock, Addendum, A4/A5 Rx print).
5. Billing ledger (split Cash/UPI/Card, discounts, Void/Refund, sequential receipts, 80mm/A5 print, EOD Cash Drawer report).
6. Admin safety tools (immutable Audit Log viewer, backup status card, `/health` endpoint).

### v2 Deferred (Only After Hospital Pays AMC)
- Automated TRAI DLT SMS & paid WhatsApp Business API
- Razorpay online advance payment gateway
- Built-in WebRTC video calling
- Full Pharmacy stock/batch/expiry & Lab analyzer integration
- Multi-branch / multi-tenant SaaS billing

---

## 7. Phased Roadmap & Hard Gates

- **Phase 0 — Repo + Azure VM Hardening:** Clean monorepo (`apps/web`, `apps/api`, `packages/shared`), strict `tsc -b --noEmit`, CI checks, Azure B1s + 2 GB swap + tuned Postgres + CF Tunnel (0 open ports) + encrypted R2 backup cron + verified restore test.
  - *Gate:* Fresh install builds cleanly; port scan shows 0 inbound ports; backup restore passes.
- **Phase 1 — Schema, Auth, RBAC & Audit:** Migrations, Argon2id cookie sessions, CSRF, staff TOTP MFA, append-only `audit_logs`, shared Zod schemas, single API client with timeout + structured errors.
  - *Gate:* Automated tests confirm `401/403` on unauthorized/cross-role requests and audit log entries recorded.
- **Phase 2 — Registry, Queue & Race-Safe Booking:** Family UHID registry, duplicate check, token queue, DB slot locking, `wa.me` tokens, morning manifest print.
  - *Gate:* 20 parallel booking calls for 1 slot → **1 success + 19 `409 SLOT_TAKEN`**.
- **Phase 3 — Doctor OPD & Print Engine:** Vitals + critical alerts, allergy banner, quick chips, Sign & Lock, Addendum, A4/A5 Rx print.
  - *Gate:* Signed Rx rejects direct edit (`409`); clean printouts verified on A4 & A5.
- **Phase 4 — Billing, Shift Report & Admin:** Split payment, Void/Refund, `Idempotency-Key`, EOD Cash Drawer report, Audit Log UI.
  - *Gate:* No receipt `DELETE` route; replayed `Idempotency-Key` returns original receipt (no duplicate).
- **Phase 5 — Shadow Pilot & Security Hardening:** 1-week parallel run alongside paper register at 1 real hospital, verify daily backup + hotspot fallback + CSP/security headers + DPDP consent notice.

---

## 8. Hard Month-10 Upgrade / Exit Trigger
**Azure for Students is strictly for build & pilot** (12-month expiry + student/non-commercial terms). Move to **paid commercial hosting** (Azure B2s ~₹1,500/mo, DigitalOcean BLR1, or Hetzner CX22 ~₹800/mo — funded by hospital AMC of **₹1,500–₹5,000/mo**) as soon as **ANY** condition triggers:
1. **Calendar reaches Month 10** of Azure Student Pack (never wait for Month 12).
2. **`pg_database_size('opd') >= 400 MB`** or **R2 bucket `>= 7 GB`**.
3. **Available RAM `< 150 MB`** for 3 consecutive daily checks.
4. **Hospital relies on it daily for live patients & billing.**

---

## 9. Work Division & Ownership (Parallel Execution Map)

To prevent merge conflicts and split-brain bugs, work is strictly partitioned by folder:

| Owner / Track | Folder | Responsibilities | Do NOT Touch |
| --- | --- | --- | --- |
| **Shared Contract** | `packages/shared/` | Zod schemas, domain types, error codes, clinical enums, IST/UHID/INR/`wa.me` helpers, unit tests | DB SQL or React UI |
| **Backend API** | `apps/api/` | Fastify server, env validation, PG pool, SQL migrations, RBAC, audit trail, idempotency, booking lock, tests | `apps/web/` |
| **Frontend Workbench** | `apps/web/` | Operations-first React UI, single API client, `@media print` A4/A5/80mm templates, keyboard flows, offline banner | `apps/api/` or `localStorage` for PHI |
| **Infra & Safety** | `infra/` & `.github/` | Azure B1s provisioning (`systemd`), Postgres tuning, CF Tunnel template, `age`-encrypted R2 backup + restore drill, health cron, CI | App business logic |

> **Rule for `fcc-claude` & Antigravity:** Always change `packages/shared/` **first** when altering any API request/response shape, then update `apps/api` and `apps/web` together, and verify `npm run typecheck && npm test && npm run build` passes before committing.

