# VitalCare OPD v2 — Project Handoff & Remaining Work

> Use this file as the starter context whenever opening **`F:\health-care`** in a new Antigravity chat or **`fcc-claude`** terminal.
> Branch: **`feat/opd-v2`** • Repo: `https://github.com/Karanlokhande-04/health-care.git` • **GitHub Actions CI: GREEN** (both `push` & `pull_request` on `ubuntu-latest`, Node 22).

## 1. Current Verified State (Do Not Rebuild What Already Passes)
- `main` (`41b5bd7`, tagged `legacy-static`): untouched original static HTML site & GitHub Pages deployment.
- `prototype/v1-react` (`69942d2`): archived React v1 prototype (do NOT merge).
- `feat/opd-v2`: complete, hardened, live-tested OPD v2 monorepo:
  - `packages/shared/`: Zod `4.6.7`, clinical constants, IST/INR/`+91`/UHID/receipt/`wa.me`/critical-vitals/token-board-masking helpers (`24/24` tests passing).
  - `apps/api/`: Fastify 5 + TypeScript + PostgreSQL 16 (`001_initial_schema.sql`), `scrypt` passwords, `HttpOnly` cookie sessions + CSRF, 15-min idle timeout, AES-256-GCM (HKDF) RFC 6238 TOTP MFA, login rate limiting (`429`), family-safe non-unique `+91` phone (normalized on write **and** duplicate lookup) + unique `UHID` + `UNK-YYYY-NNN`, IST-safe `toDateStr()`, GiST double-booking lock, Sign & Lock + versioned addenda, split Cash/UPI(UTR)/Card billing, Void-not-Delete (`405` on `DELETE`), EOD Cash Drawer report, self `change-password`, admin `reset-password`, **strictly zero-PHI public waiting-room feed (`GET /api/v1/board`, today IST only)**, append-only `audit_logs` (`17/17` unit+integration tests + `41/41` live PG16 stress tests + `verify-live.ts` passing).
  - `apps/web/`: distinctive **Warm Ivory Paper + Deep Forest Pine + Signal Vermilion** React 19 + Tailwind v4 workbench (`Plus Jakarta Sans` + `IBM Plex Mono`) with `Login`, `Queue` (auto-refresh, `Call Next`, delay notify, morning manifest), `Patients` (DPDP Act 2023 consent notice, vitals & visits history), `Doctor OPD` (live pre-save critical vitals preview, Quick-Rx & Template Studio drawer), `Billing` (split legs, `Collect` balance, `Refund`, `Void`, reprint), `Admin & Audit` (Departments, MFA warning, filterable audit log), `Ops Status` (standalone when logged out), **`Ctrl+K` Command Palette** (race-safe search + keyboard scroll), **`/board` Waiting-Room TV Display** (zero-PHI, fullscreen TV mode, single-context Web Audio chime, never auto-locks), verified `@media print` **A4 Rx / A5 Rx / 80mm receipt (`DUPLICATE COPY` + `VOIDED`) / Morning OPD Manifest** (all 1 page, zero clipping), Cloudflare Pages `_headers` + `_redirects` + `robots.txt`, zero `localStorage` PHI, zero SW cache (`5/5` tests + Playwright E2E `opd-workflow.spec.ts` passing).
  - `infra/` & CI: Azure Student B1s provisioning (`SKIP_UFW_ENABLE=1` safe default + `cloudflared` active guard before UFW enable, 2 GB swap, Postgres tuned `max_connections=25`, `work_mem=2MB`), hardened `vitalcare-api.service` (`--max-old-space-size=192`, `MemoryMax=384M`), Cloudflare Tunnel template, `age`-encrypted daily R2 backup, disk-backed restore drill (local PG16 dump/restore parity verified), health cron, `RUNBOOK.md`.
  - `package-lock.json`: includes Linux x64 glibc optional native binaries (`lightningcss-linux-x64-gnu`, `@tailwindcss/oxide-linux-x64-gnu`, `@rolldown/binding-linux-x64-gnu`) so GitHub Actions & Cloudflare Pages Linux `npm ci` pass cleanly.
- `npm audit --omit=dev --audit-level=high`: **0 vulnerabilities**.
- Local dev DB already migrated & seeded (`karanlokhande2006@gmail.com` created locally as `ADMIN` — **password is NEVER stored in git**; change it & enable TOTP MFA before pilot).
- Local `wrangler` (`4.175.0`) is logged in to Cloudflare (`oplokhande605@gmail.com`); **no Pages project created yet**, and **R2 needs to be enabled once in the Cloudflare Dashboard** before creating `vitalcare-backups`. `az`, `cloudflared`, `age`, and `rclone` are not yet installed locally.

## 2. How to Start Locally (`F:\health-care`)
```powershell
cd F:\health-care
npm run db:up          # starts PostgreSQL 16 container (Docker Desktop must be running)
npm run dev:api        # http://127.0.0.1:4000/health
npm run dev:web        # http://localhost:5173
```
Run verification anytime:
```powershell
npm run typecheck
npm run build
npm test
npm run db:verify --workspace=@vitalcare/api
npm run db:stress --workspace=@vitalcare/api
```

## 3. Remaining Work (Only What's Left Before Live Pilot)
1. **Real printer test:** Print test **A4 Rx**, **A5 Rx**, **80mm receipt** (`DUPLICATE COPY` & `VOIDED`), and **morning OPD manifest** on actual clinic laser/thermal printers.
2. **Cloudflare + Azure B1s Provisioning** (follow `infra/RUNBOOK.md`):
   - Create Azure for Students Ubuntu 24.04 **B1s** VM (Central India)
   - Run `infra/azure/provision-b1s.sh` (keep `SKIP_UFW_ENABLE=1` until CF Tunnel SSH is verified!)
   - Enable **R2** in Cloudflare Dashboard + create private bucket `vitalcare-backups`
   - Deploy `apps/web/dist` to **Cloudflare Pages** (with `VITE_API_BASE_URL=https://api.<domain>/api/v1`)
   - Set up **Cloudflare Zero Trust Tunnel** (`api.<domain>`, `ssh.<domain>` behind Email OTP)
   - Generate `age` keypair (**private key offline in 2 places**, only public key on VM) + configure daily R2 backup + run **1 real encrypted restore drill**
   - Change all default/dev passwords + enable **TOTP MFA** on every `ADMIN` and `DOCTOR` account
3. **1-Week Shadow Pilot** alongside paper register at 1 hospital.
4. **Month-10 Upgrade Trigger:** Move to paid commercial hosting (Azure B2s / DigitalOcean BLR1 / Hetzner CX22) when **Month 10 hits**, DB `>= 400 MB`, RAM `< 150 MB` for 3 days, R2 `>= 7 GB`, or live hospital reliance begins.

## 4. Antigravity + `fcc-claude` Workflow Rules
- **Always edit `packages/shared/` first** when changing any API contract.
- **One owner per folder:** Antigravity handles live runtime/DB/verification/git pushes; `fcc-claude` handles targeted read-only audits (`--permission-mode plan`) or scoped edits in one folder (`apps/web/` or `apps/api/`).
- **Never commit:** `.env`, real passwords, `*.dump`, `*.sql.gz`, `*.age`, `*.gpg`, `node_modules/`.
- **Always run before push:** `npm run typecheck && npm run build && npm test`.
