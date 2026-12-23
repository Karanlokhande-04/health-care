# VitalCare OPD v2 — Project Handoff & Remaining Work

> Use this file as the starter context whenever opening **`F:\health-care`** in a new Antigravity chat or **`fcc-claude`** terminal.
> Branch: **`feat/opd-v2`** • Latest verified commit before this file: **`f2b4537`** • Repo: `https://github.com/Karanlokhande-04/health-care.git`

## 1. Current Verified State (Do Not Rebuild What Already Passes)
- `main` (`41b5bd7`, tagged `legacy-static`): untouched original static HTML site.
- `prototype/v1-react` (`69942d2`): archived React v1 prototype (do NOT merge).
- `feat/opd-v2`: complete, hardened, live-tested OPD v2 monorepo:
  - `packages/shared/`: Zod `4.6.7`, clinical constants, IST/INR/`+91`/UHID/receipt/`wa.me`/critical-vitals helpers (`23/23` tests passing).
  - `apps/api/`: Fastify 5 + TypeScript + PostgreSQL 16 (`001_initial_schema.sql`), `scrypt` passwords, `HttpOnly` cookie sessions + CSRF, 15-min idle timeout, AES-256-GCM (HKDF) RFC 6238 TOTP MFA, login rate limiting (`429`), family-safe non-unique `+91` phone + unique `UHID` + `UNK-YYYY-NNN`, GiST double-booking lock, Sign & Lock + versioned addenda, split Cash/UPI(UTR)/Card billing, Void-not-Delete (`405` on `DELETE`), EOD Cash Drawer report, self `change-password`, admin `reset-password`, append-only `audit_logs` (`16/16` unit+integration tests + `41/41` live PG16 stress tests + `verify-live.ts` passing).
  - `apps/web/`: flat clinical React 19 + Tailwind v4 workbench (`Login`, `Queue`, `Patients`, `Doctor OPD`, `Billing`, `Admin & Audit`, `Ops Status`), `@media print` A4/A5 Rx & 80mm receipt, one-time temp password copy box, zero `localStorage` PHI, zero SW cache (`5/5` tests passing).
  - `infra/`: Azure Student B1s provisioning (`SKIP_UFW_ENABLE=1` safe default, 2 GB swap, Postgres tuned `max_connections=25`, `work_mem=2MB`), hardened `vitalcare-api.service` (`--max-old-space-size=192`, `MemoryMax=384M`), Cloudflare Tunnel template, `age`-encrypted daily R2 backup, disk-backed restore drill, health cron, `RUNBOOK.md`.
- `npm audit --omit=dev`: **0 vulnerabilities**.
- Local dev DB already migrated & seeded (`karanlokhande2006@gmail.com` created locally as `ADMIN` — **password is NEVER stored in git**; change it & enable TOTP MFA before pilot).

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
1. **Run Playwright E2E in browser** against running `dev:api` + `dev:web`: `apps/web/e2e/opd-workflow.spec.ts` (needs `@playwright/test` installed temporarily or globally).
2. **Real printer test:** Print test **A4 Rx**, **A5 Rx**, **80mm receipt** (`DUPLICATE COPY`), and **morning OPD manifest** on actual clinic printer.
3. **Cloudflare + Azure B1s Provisioning** (follow `infra/RUNBOOK.md`):
   - Create Azure for Students Ubuntu 24.04 **B1s** VM (Central India)
   - Run `infra/azure/provision-b1s.sh` (keep `SKIP_UFW_ENABLE=1` until CF Tunnel SSH is verified!)
   - Set up Cloudflare Pages (frontend) + Zero Trust Tunnel (`api.<domain>`) + private R2 bucket
   - Generate `age` keypair (**private key offline**, only public key on VM) + configure daily R2 backup + run **1 real restore drill**
   - Change all default/dev passwords + enable **TOTP MFA** on every `ADMIN` and `DOCTOR` account
4. **1-Week Shadow Pilot** alongside paper register at 1 hospital.
5. **Month-10 Upgrade Trigger:** Move to paid commercial hosting (Azure B2s / DigitalOcean BLR1 / Hetzner CX22) when **Month 10 hits**, DB `>= 400 MB`, RAM `< 150 MB` for 3 days, R2 `>= 7 GB`, or live hospital reliance begins.

## 4. Antigravity + `fcc-claude` Workflow Rules
- **Always edit `packages/shared/` first** when changing any API contract.
- **One owner per folder:** Antigravity handles live runtime/DB/verification/git pushes; `fcc-claude` handles targeted read-only audits (`--permission-mode plan`) or scoped edits in one folder (`apps/web/` or `apps/api/`).
- **Never commit:** `.env`, real passwords, `*.dump`, `*.sql.gz`, `*.age`, `*.gpg`, `node_modules/`.
- **Always run before push:** `npm run typecheck && npm run build && npm test`.
