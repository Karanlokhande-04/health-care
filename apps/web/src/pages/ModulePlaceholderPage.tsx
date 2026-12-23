import { ArrowLeft, CheckSquare, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface ModulePlaceholderPageProps {
  readonly title: string;
  readonly routePath: string;
  readonly phase: string;
  readonly summary: string;
  readonly deliverables: readonly string[];
  readonly acceptanceGate: string;
}

export function ModulePlaceholderPage({
  title,
  routePath,
  phase,
  summary,
  deliverables,
  acceptanceGate,
}: ModulePlaceholderPageProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h1>
            <span className="op-badge-slate tabular-nums">{phase}</span>
            <code className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
              {routePath}
            </code>
          </div>
          <p className="mt-1 text-sm text-slate-600">{summary}</p>
        </div>
        <Link to="/" className="op-btn-secondary">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Ops Status
        </Link>
      </div>

      <div className="op-card">
        <div className="op-card-header bg-slate-50">
          <div className="flex items-center gap-2 text-slate-800">
            <Lock className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Module Not Yet Active in Phase 0</h2>
          </div>
          <span className="op-badge-amber">GATED BY {phase}</span>
        </div>
        <div className="op-card-body space-y-4">
          <p className="text-sm text-slate-700">
            No mock data, empty placeholder tables, or browser-side PHI storage are mounted on this route. This module
            activates once its backend contract and database migrations land in{' '}
            <strong className="font-semibold text-slate-900">{phase}</strong>.
          </p>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Planned Scope</h3>
            <ul className="mt-2 space-y-1.5">
              {deliverables.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-slate-700">
                  <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#0f766e]" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs text-teal-900">
            <span className="font-semibold">Hard Acceptance Gate:</span> {acceptanceGate}
          </div>
        </div>
      </div>
    </div>
  );
}
