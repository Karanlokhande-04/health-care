import {
  CheckCircle2,
  Database,
  Lock,
  PhoneCall,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import type { ApiConnectivityContext } from '@/components/WorkbenchLayout';
import {
  ApiError,
  type HealthResponse,
  type ReadyResponse,
  fetchHealth,
  fetchReady,
  getApiOrigin,
} from '@/lib/api';

type CheckState = 'checking' | 'ok' | 'error';

interface ProbeStatus<T> {
  readonly state: CheckState;
  readonly latencyMs: number | null;
  readonly data: T | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly checkedAt: string | null;
}

const INITIAL_HEALTH_STATE: ProbeStatus<HealthResponse> = {
  state: 'checking',
  latencyMs: null,
  data: null,
  errorCode: null,
  errorMessage: null,
  checkedAt: null,
};

const INITIAL_READY_STATE: ProbeStatus<ReadyResponse> = {
  state: 'checking',
  latencyMs: null,
  data: null,
  errorCode: null,
  errorMessage: null,
  checkedAt: null,
};

interface RoadmapPhase {
  readonly phase: string;
  readonly title: string;
  readonly status: 'active' | 'pending';
  readonly scope: string;
  readonly gate: string;
  readonly to?: string;
}

const ROADMAP_PHASES: readonly RoadmapPhase[] = [
  {
    phase: 'Phase 0',
    title: 'Monorepo Shell & VM Hardening',
    status: 'active',
    scope: 'Clean workspace, strict tsc -b, tuned Postgres 16, Cloudflare Tunnel, encrypted R2 backup cron.',
    gate: 'Fresh build passes; 0 inbound ports; backup restore drill verified.',
  },
  {
    phase: 'Phase 1',
    title: 'Auth, RBAC & Append-Only Audit',
    status: 'pending',
    scope: 'Argon2id cookie sessions, CSRF, staff TOTP MFA, 15-min idle lock, immutable audit_logs.',
    gate: '401/403 verified across roles; every mutation writes an audit entry.',
    to: '/admin',
  },
  {
    phase: 'Phase 2',
    title: 'Queue, UHID Registry & Race-Safe Booking',
    status: 'pending',
    scope: 'Phone-first family UHID, duplicate warning, token queue, DB slot locks, wa.me links, manifest print.',
    gate: '20 parallel bookings for 1 slot yield 1 success and 19 HTTP 409 SLOT_TAKEN.',
    to: '/queue',
  },
  {
    phase: 'Phase 3',
    title: 'Doctor OPD Desk & Rx Print Engine',
    status: 'pending',
    scope: '3-ID sticky header, explicit allergy state, vitals red flags, Sign & Lock, Addendum, A4/A5 Rx print.',
    gate: 'Locked Rx rejects direct edit (409); A4 & A5 printouts verified.',
    to: '/doctor',
  },
  {
    phase: 'Phase 4',
    title: 'Billing Counter, Void/Refund & Shift Report',
    status: 'pending',
    scope: 'Split Cash/UPI/Card payments, Idempotency-Key, gapless receipts, 80mm thermal & EOD cash report.',
    gate: 'No DELETE receipt route; replayed Idempotency-Key returns original receipt.',
    to: '/billing',
  },
  {
    phase: 'Phase 5',
    title: 'Shadow Pilot & Security Hardening',
    status: 'pending',
    scope: '1-week parallel run alongside paper register, CSP headers, hotspot SOP, DPDP consent notice.',
    gate: 'Zero state mismatch across 7 days + verified daily encrypted restore.',
  },
];

interface SafetyRule {
  readonly title: string;
  readonly detail: string;
}

const SAFETY_RULES: readonly SafetyRule[] = [
  {
    title: '0 Open Inbound Ports',
    detail: 'Azure NSG denies all inbound traffic (22, 80, 443, 5432). Traffic enters only via Cloudflare Tunnel.',
  },
  {
    title: 'Daily Encrypted R2 Backup',
    detail: 'Compressed pg_dump encrypted with age/gpg (offline private key). 30 daily + 12 monthly snapshots.',
  },
  {
    title: 'Void-not-Delete Ledger',
    detail: 'Paid receipts have no DELETE route. Corrections create Void/Refund records with mandatory reason.',
  },
  {
    title: 'Sign & Lock Prescriptions',
    detail: 'Signed Rx rows are immutable. Post-lock changes append a versioned Addendum marked "Revised".',
  },
  {
    title: 'Zero PHI in Browser Storage',
    detail: 'No localStorage tokens, no mock fallbacks, and zero Service Worker caching of /api/ or /auth/.',
  },
  {
    title: 'Month-10 Azure Exit Trigger',
    detail: 'Migrate to paid commercial hosting at Month 10, DB ≥ 400 MB, R2 ≥ 7 GB, RAM < 150 MB, or live billing.',
  },
];

const IST_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatCheckedAt(): string {
  return `${IST_TIME_FORMATTER.format(new Date())} IST`;
}

function getBadgeClass(state: CheckState): string {
  if (state === 'ok') {
    return 'op-badge-emerald';
  }
  if (state === 'error') {
    return 'op-badge-rose';
  }
  return 'op-badge-slate';
}

function getBadgeText(state: CheckState): string {
  if (state === 'ok') {
    return 'REACHABLE';
  }
  if (state === 'error') {
    return 'UNREACHABLE';
  }
  return 'CHECKING';
}

export function WorkbenchHomePage() {
  const outletContext = useOutletContext<ApiConnectivityContext | undefined>();
  const [health, setHealth] = useState<ProbeStatus<HealthResponse>>(INITIAL_HEALTH_STATE);
  const [ready, setReady] = useState<ProbeStatus<ReadyResponse>>(INITIAL_READY_STATE);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const runProbes = useCallback(async () => {
    setIsRefreshing(true);
    setHealth((prev) => ({ ...prev, state: 'checking' }));
    setReady((prev) => ({ ...prev, state: 'checking' }));

    const [healthResult, readyResult] = await Promise.allSettled([fetchHealth(), fetchReady()]);
    const checkedAt = formatCheckedAt();

    if (healthResult.status === 'fulfilled') {
      setHealth({
        state: 'ok',
        latencyMs: healthResult.value.latencyMs,
        data: healthResult.value.data,
        errorCode: null,
        errorMessage: null,
        checkedAt,
      });
    } else {
      const error = healthResult.reason;
      setHealth({
        state: 'error',
        latencyMs: null,
        data: null,
        errorCode: error instanceof ApiError ? error.code : 'UNKNOWN',
        errorMessage: error instanceof Error ? error.message : 'Health probe failed.',
        checkedAt,
      });
    }

    if (readyResult.status === 'fulfilled') {
      setReady({
        state: 'ok',
        latencyMs: readyResult.value.latencyMs,
        data: readyResult.value.data,
        errorCode: null,
        errorMessage: null,
        checkedAt,
      });
    } else {
      const error = readyResult.reason;
      setReady({
        state: 'error',
        latencyMs: null,
        data: null,
        errorCode: error instanceof ApiError ? error.code : 'UNKNOWN',
        errorMessage: error instanceof Error ? error.message : 'Readiness probe failed.',
        checkedAt,
      });
    }

    setIsRefreshing(false);
    outletContext?.recheckConnectivity();
  }, [outletContext]);

  useEffect(() => {
    void runProbes();
    // Run initial probe once on mount; manual retry re-invokes runProbes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apiOrigin = getApiOrigin();

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Operational Status — Phase 0 Workbench
            </h1>
            <span className="op-badge-teal">PHASE 0 SHELL</span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Live connectivity probes and deployment readiness gates. Zero mock data, zero simulated telemetry.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void runProbes();
          }}
          disabled={isRefreshing}
          className="op-btn-secondary"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          Re-run Probes
        </button>
      </div>

      {/* Live API probes */}
      <section aria-labelledby="live-probes-heading" className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="op-card">
          <div className="op-card-header">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <h2 id="live-probes-heading" className="text-sm font-semibold text-slate-900">
                API Liveness (<code className="font-mono text-xs">/health</code>)
              </h2>
            </div>
            <span className={getBadgeClass(health.state)}>{getBadgeText(health.state)}</span>
          </div>
          <div className="op-card-body space-y-2.5 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Target</span>
              <code className="truncate font-mono text-xs text-slate-800">{apiOrigin}/health</code>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Latency</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {health.latencyMs !== null ? `${health.latencyMs} ms` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Reported Status</span>
              <span className="font-medium text-slate-900">
                {health.data?.status ?? (health.errorCode ? `${health.errorCode}` : '—')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Last Checked</span>
              <span className="text-xs text-slate-600 tabular-nums">{health.checkedAt ?? '—'}</span>
            </div>
            {health.state === 'error' && health.errorMessage ? (
              <div className="flex items-start gap-2 rounded border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-800">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{health.errorMessage}</span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="op-card">
          <div className="op-card-header">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                API &amp; DB Readiness (<code className="font-mono text-xs">/ready</code>)
              </h2>
            </div>
            <span className={getBadgeClass(ready.state)}>{getBadgeText(ready.state)}</span>
          </div>
          <div className="op-card-body space-y-2.5 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Target</span>
              <code className="truncate font-mono text-xs text-slate-800">{apiOrigin}/ready</code>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Latency</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {ready.latencyMs !== null ? `${ready.latencyMs} ms` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Database</span>
              <span className="font-medium text-slate-900">
                {ready.data?.database ?? ready.data?.status ?? (ready.errorCode ? `${ready.errorCode}` : '—')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Last Checked</span>
              <span className="text-xs text-slate-600 tabular-nums">{ready.checkedAt ?? '—'}</span>
            </div>
            {ready.state === 'error' && ready.errorMessage ? (
              <div className="flex items-start gap-2 rounded border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-800">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{ready.errorMessage}</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Module Readiness Checklist */}
      <section aria-labelledby="roadmap-heading" className="op-card">
        <div className="op-card-header">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h2 id="roadmap-heading" className="text-sm font-semibold text-slate-900">
              Module Readiness Checklist &amp; Hard Gates
            </h2>
          </div>
          <span className="op-badge-slate tabular-nums">6 Phases</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2">Phase</th>
                <th className="px-4 py-2">Module / Deliverable</th>
                <th className="px-4 py-2">Hard Acceptance Gate</th>
                <th className="px-4 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ROADMAP_PHASES.map((item) => (
                <tr key={item.phase} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 align-top font-mono text-xs font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                    {item.phase}
                  </td>
                  <td className="px-4 py-2.5 align-top">
                    <div className="font-medium text-slate-900">
                      {item.to ? (
                        <Link to={item.to} className="hover:text-[#0f766e] hover:underline">
                          {item.title}
                        </Link>
                      ) : (
                        item.title
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">{item.scope}</div>
                  </td>
                  <td className="px-4 py-2.5 align-top text-xs text-slate-700">{item.gate}</td>
                  <td className="px-4 py-2.5 align-top text-right">
                    {item.status === 'active' ? (
                      <span className="op-badge-amber">IN PROGRESS</span>
                    ) : (
                      <span className="op-badge-slate">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        PLANNED
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Data-Safety & Architecture Rules + Emergency Disclaimer */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section aria-labelledby="safety-rules-heading" className="op-card lg:col-span-2">
          <div className="op-card-header">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
              <h2 id="safety-rules-heading" className="text-sm font-semibold text-slate-900">
                Data-Safety &amp; Architecture Rules (Non-Negotiable)
              </h2>
            </div>
            <span className="op-badge-teal">ENFORCED</span>
          </div>
          <div className="op-card-body grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SAFETY_RULES.map((rule) => (
              <div key={rule.title} className="rounded border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-xs font-semibold text-slate-900">{rule.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{rule.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="emergency-disclaimer-heading" className="op-card border-rose-200">
          <div className="op-card-header bg-rose-50">
            <div className="flex items-center gap-2 text-rose-900">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <h2 id="emergency-disclaimer-heading" className="text-sm font-semibold">
                Emergency Care Policy
              </h2>
            </div>
            <span className="op-badge-rose tabular-nums">108 / 112</span>
          </div>
          <div className="op-card-body space-y-3 text-xs leading-relaxed text-slate-700">
            <p>
              VitalCare OPD does <strong>not</strong> simulate ambulance dispatch, fake triage routing, or live GPS
              tracking.
            </p>
            <div className="flex items-center gap-2 rounded border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-900">
              <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">National Emergency: 108 (Ambulance) / 112</span>
            </div>
            <p className="text-slate-600">
              For life-threatening emergencies at reception, direct staff to the hospital ER desk immediately and use
              the official 108 / 112 helpline.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
