import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { API_BASE_URL, ApiError, fetchHealth, fetchReady, type HealthResponse, type ReadyResponse } from '@/lib/api';

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m ${sec % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function WorkbenchHomePage({ standalone = false }: { standalone?: boolean }) {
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

  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-[#17201e]">Operations &amp; System Status</h1>
          <p className="text-xs text-[#58635f]">Live probes against {API_BASE_URL} • Zero fake telemetry</p>
        </div>
        <div className="flex items-center gap-2">
          {standalone && (
            <Link to="/login" className="op-btn-secondary">
              <ArrowLeft className="h-3.5 w-3.5" />
              Staff Sign-In
            </Link>
          )}
          <button type="button" onClick={() => void runChecks()} disabled={checking} className="op-btn-secondary">
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Re-check API
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="op-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#17201e]">API Liveness (/health)</h2>
            {health?.ok ? (
              <span className="op-badge-emerald">
                <CheckCircle2 className="h-3.5 w-3.5" /> UP ({health.ms} ms)
              </span>
            ) : (
              <span className="op-badge-rose">
                <XCircle className="h-3.5 w-3.5" /> {health ? 'DOWN' : 'CHECKING'}
              </span>
            )}
          </div>
          {health?.data ? (
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div className="rounded-md border border-[#ece7dc] bg-[#faf8f4] p-2.5">
                <dt className="text-[10px] font-semibold uppercase text-[#58635f]">Memory RSS</dt>
                <dd className="mt-0.5 text-base font-bold text-[#17201e]">{health.data.memoryMb} MB</dd>
              </div>
              <div className="rounded-md border border-[#ece7dc] bg-[#faf8f4] p-2.5">
                <dt className="text-[10px] font-semibold uppercase text-[#58635f]">Uptime</dt>
                <dd className="mt-0.5 text-base font-bold text-[#17201e]">{formatUptime(health.data.uptimeSec)}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-xs text-[#912018]">{health?.error ?? 'Checking…'}</p>
          )}
        </div>

        <div className="op-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#17201e]">Database Readiness (/ready)</h2>
            {ready?.ok ? (
              <span className="op-badge-emerald">
                <CheckCircle2 className="h-3.5 w-3.5" /> DB UP ({ready.ms} ms)
              </span>
            ) : (
              <span className="op-badge-rose">
                <XCircle className="h-3.5 w-3.5" /> {ready ? 'DB DOWN' : 'CHECKING'}
              </span>
            )}
          </div>
          <p className="mt-3 text-xs text-[#58635f]">
            {ready?.ok
              ? `PostgreSQL ready (query latency: ${ready.data?.latencyMs ?? '—'} ms).`
              : ready?.error ?? 'Checking…'}
          </p>
          <p className="mt-2 text-[11px] text-[#6e7975]">
            Emergency? Do not rely on software status — dial <strong className="text-[#912018]">108 / 112</strong> directly.
          </p>
        </div>
      </div>

      <div className="op-card p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#17201e]">
          <ShieldCheck className="h-4 w-4 text-[#0f5c52]" />
          Data Safety &amp; Commercial Readiness Guarantees
        </h2>
        <ul className="mt-3 grid gap-2 text-xs text-[#24302c] sm:grid-cols-2">
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">Zero localStorage PHI, passwords, or JWTs</li>
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">HttpOnly cookie sessions + CSRF + 15-min idle lock</li>
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">TOTP MFA (RFC 6238) built-in for staff</li>
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">DB-level double-booking GiST exclusion lock</li>
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">Signed prescriptions locked + versioned addenda</li>
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">Receipts immutable (405 on DELETE, Void with reason)</li>
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">Append-only audit log on PHI &amp; billing actions</li>
          <li className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5">Zero inbound ports (Azure B1s + Cloudflare Tunnel)</li>
        </ul>
      </div>

      <div className="rounded-lg border border-[#ecc88e] bg-[#fdf4e3] p-3.5 text-xs text-[#92400e]">
        <strong>Month-10 Upgrade Trigger:</strong> Migrate off Azure Student B1s to paid commercial hosting when DB ≥ 400 MB, available RAM &lt; 150 MB for 3 consecutive days, R2 ≥ 7 GB, calendar hits Month 10, or live hospital reliance begins.
      </div>
    </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen bg-[#f5f2ec] px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-4xl">{content}</div>
      </div>
    );
  }
  return content;
}
