# VitalCare OPD v2

Operations-first OPD management system designed for **individual Indian hospitals** (₹0–₹70/mo pilot budget on Azure for Students B1s + Cloudflare Pages / Zero Trust Tunnel / R2).

> Full architecture, data-safety rules, Indian hospital scenario matrix, and Month-10 upgrade trigger: **[docs/ARCHITECTURE_PLAN.md](./docs/ARCHITECTURE_PLAN.md)**

## Monorepo Structure

```text
packages/shared/   Single source of truth: Zod schemas, TS types, error codes, IST/UHID/wa.me helpers
apps/api/          Fastify + TypeScript + PostgreSQL API (127.0.0.1 only, migrations, audit trail)
apps/web/          React 19 + Vite + Tailwind v4 flat clinical workbench (zero SW PHI cache)
infra/             Azure B1s hardening, Cloudflare Tunnel template, encrypted R2 backups, health cron
docs/              Locked architecture plan & ADRs
```

## Quick Start (Local Dev)

```bash
cp .env.example .env
npm install
npm run db:up          # starts PostgreSQL 16 locally on 127.0.0.1:5432
npm run db:migrate     # runs SQL migrations
npm run dev:api        # http://127.0.0.1:4000/health
npm run dev:web        # http://localhost:5173
```

## Verification Commands

```bash
npm run typecheck      # runs tsc -b --noEmit across ALL workspaces
npm test               # runs Vitest unit tests across workspaces
npm run build          # builds shared -> api -> web
```

## Git Branch Layout

- `main` (`legacy-static` tag): original static HTML website
- `prototype/v1-react`: archived React v1 prototype (kept for reference, not merged)
- `feat/opd-v2`: active commercial OPD v2 rebuild
