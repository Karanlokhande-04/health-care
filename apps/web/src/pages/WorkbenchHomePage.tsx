import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { API_BASE_URL, ApiError, fetchHealth, fetchReady, type HealthResponse, type ReadyResponse } from '@/lib/api';

export function WorkbenchHomePage() {
  const [health, setHealth] = useState<{ ok: boolean; ms: number; data?: HealthResponse; error?: string } | null>(null);
  const [ready, setReady] = useState<{ ok: boolean; ms: number; data?: ReadyResponse; error?: string } | null>(null);
  const [checking, setChecking] = useState(false);

  const runChecks = useCallback(async () => {
    setChecking(true);
    const t0 = performance.now();
    try {
      const data = await fetchHealth();
      setHealth({ ok: true, ms: Math.round(performance.now() - t0), data });
    } catch (err) {
      setHealth({
        ok: false,
        ms: Math.round(performance.now() - t0),
        error: err instanceof ApiError ? err.message : 'Unreachable',
      });
    }

    const t1 = performance.now();
    try {
      const data = await fetchReady();
      setReady({ ok: true, ms: Math.round(performance.now() - t1), data });
    } catch (err) {
      setReady({
        ok: false,
        ms: Math.round(performance.now() - t1),
        error: err instanceof ApiError ? err.message : 'Database unreachable',
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runChecks();
  }, [runChecks]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Operations & System Status</h1>
          <p className="text-xs text-slate-500">Live probes against {API_BASE_URL} • Zero fake telemetry</p>
        </div>
        <button type="button" onClick={() => void runChecks()} disabled={checking} className="op-btn-secondary">
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          Re-check API
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="op-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">API Liveness (/health)</h2>
            {health?.ok ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> UP ({health.ms} ms)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                <XCircle className="h-3.5 w-3.5" /> DOWN
              </span>
            )}
          </div>
          {health?.data ? (
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div><dt className="text-slate-500">Memory RSS</dt><dd className="font-semibold">{health.data.memoryMb} MB</dd></div>
              <div><dt className="text-slate-500">Uptime</dt><dd className="font-semibold">{health.data.uptimeSec}s</dd></div>
            </dl>
          ) : (
            <p className="mt-2 text-xs text-rose-700">{health?.error ?? 'Checking…'}</p>
          )}
        </div>

        <div className="op-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Database Readiness (/ready)</h2>
            {ready?.ok ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> DB UP ({ready.ms} ms)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                <XCircle className="h-3.5 w-3.5" /> DB DOWN
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {ready?.ok
              ? `PostgreSQL ready (query latency: ${ready.data?.latencyMs ?? '—'} ms).`
              : ready?.error ?? 'Checking…'}
          </p>
        </div>
      </div>

      <div className="op-card p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-teal-700" />
          Data Safety & Commercial Readiness Checklist
        </h2>
        <ul className="mt-3 grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
          <li className="rounded border border-slate-200 p-2">✅ Zero localStorage PHI / passwords / JWTs</li>
          <li className="rounded border border-slate-200 p-2">✅ HttpOnly cookie sessions + CSRF + 15-min idle lock</li>
          <li className="rounded border border-slate-200 p-2">✅ TOTP MFA setup built-in (RFC 6238)</li>
          <li className="rounded border border-slate-200 p-2">✅ DB-level double-booking GiST exclusion lock</li>
          <li className="rounded border border-slate-200 p-2">✅ Signed encounters locked + versioned addenda</li>
          <li className="rounded border border-slate-200 p-2">✅ Receipts immutable (405 on DELETE, Void with reason)</li>
          <li className="rounded border border-slate-200 p-2">✅ Append-only audit log on PHI & billing actions</li>
          <li className="rounded border border-slate-200 p-2">✅ Zero inbound ports (Azure B1s + Cloudflare Tunnel)</li>
        </ul>
      </div>

      <div className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
        <strong>Month-10 Upgrade Trigger:</strong> Migrate off Azure Student B1s to paid commercial hosting when DB ≥ 400 MB, available RAM &lt; 150 MB for 3 consecutive days, R2 ≥ 7 GB, calendar hits Month 10, or live hospital reliance begins.
      </div>
    </div>
  );
}
