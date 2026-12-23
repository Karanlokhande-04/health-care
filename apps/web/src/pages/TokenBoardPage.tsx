import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppointmentDto, HospitalSettingsDto } from '@vitalcare/shared';
import { opdApi } from '@/lib/api';

function todayIstIso(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Privacy-safe patient label for public waiting-room screens: First initial + UHID last 4 only. */
function maskPatientLabel(name: string, uhid: string): string {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const suffix = uhid.slice(-4);
  return `${initial}. ••••${suffix}`;
}

function playCallChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.38);
    });
  } catch {
    // Browser blocked autoplay chime before user interaction.
  }
}

export function TokenBoardPage() {
  const [rows, setRows] = useState<AppointmentDto[]>([]);
  const [settings, setSettings] = useState<HospitalSettingsDto | null>(null);
  const [clock, setClock] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevCalledRef = useRef<Set<string>>(new Set());

  const loadBoard = useCallback(async () => {
    try {
      const [apts, hosp] = await Promise.all([
        opdApi.appointments.list({ date: todayIstIso() }),
        opdApi.settings.get().catch(() => null),
      ]);
      const nowCalledIds = new Set(apts.filter((r) => r.queueStatus === 'CALLED').map((r) => r.id));
      let hasNewCall = false;
      for (const id of nowCalledIds) {
        if (!prevCalledRef.current.has(id)) hasNewCall = true;
      }
      prevCalledRef.current = nowCalledIds;
      if (hasNewCall && soundEnabled) playCallChime();

      setRows(apts);
      if (hosp) setSettings(hosp);
      setError(null);
      setLastUpdated(
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(new Date()),
      );
    } catch {
      setError('Unable to refresh queue. Retrying automatically…');
    }
  }, [soundEnabled]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => void loadBoard(), 10_000);
    return () => clearInterval(id);
  }, [autoRefresh, loadBoard]);

  useEffect(() => {
    const tick = () => {
      setClock(
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date()),
      );
    };
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on unsupported kiosks.
    }
  };

  const { nowServing, upNext, onHold } = useMemo(() => {
    const serving = rows.filter((r) => r.queueStatus === 'CALLED' || r.queueStatus === 'IN_CONSULT');
    const waiting = rows.filter((r) => r.queueStatus === 'WAITING');
    const hold = rows.filter((r) => r.queueStatus === 'HOLD');
    return { nowServing: serving, upNext: waiting.slice(0, 10), onHold: hold };
  }, [rows]);

  return (
    <div className="min-h-screen bg-[#0a1a18] text-[#f3efe6] flex flex-col">
      {/* Board Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1f443e] bg-[#0f2a26] px-6 py-4">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#d97706] text-2xl font-extrabold text-[#0a1a18]">
            +
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              {settings?.name ?? 'VitalCare Hospital'} — Live OPD Display
            </h1>
            <p className="text-xs text-[#9cb5af]">
              Privacy-safe waiting-room screen • Initial &amp; UHID last 4 only • Auto-refresh {autoRefresh ? '10s ON' : 'PAUSED'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 font-mono text-sm font-semibold tabular-nums text-[#f6cf7f]">
            {clock} IST
          </span>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2b5b53] bg-[#153631] px-2.5 py-1.5 text-xs font-medium text-[#e4efe9] hover:bg-[#1e4b44]"
            title="Toggle call chime"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#f6cf7f]" /> : <VolumeX className="h-3.5 w-3.5" />}
            Chime
          </button>
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2b5b53] bg-[#153631] px-2.5 py-1.5 text-xs font-medium text-[#e4efe9] hover:bg-[#1e4b44]"
          >
            {autoRefresh ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoRefresh ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={() => void loadBoard()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2b5b53] bg-[#153631] px-2.5 py-1.5 text-xs font-medium text-[#e4efe9] hover:bg-[#1e4b44]"
            aria-label="Refresh board"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2b5b53] bg-[#153631] px-2.5 py-1.5 text-xs font-medium text-[#e4efe9] hover:bg-[#1e4b44]"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            TV Mode
          </button>
          <Link
            to="/queue"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3d7369] bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Desk
          </Link>
        </div>
      </header>

      {error && (
        <div className="bg-[#912018] px-6 py-2 text-center text-xs font-semibold text-white">
          {error}
        </div>
      )}

      {/* Main Split Board */}
      <main className="grid flex-1 gap-6 p-6 lg:grid-cols-12">
        {/* NOW SERVING / CALLED */}
        <section className="lg:col-span-7 flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-[#f6cf7f]">
              Now Serving / Calling
            </h2>
            <span className="font-mono text-xs text-[#9cb5af]">{nowServing.length} active</span>
          </div>

          {nowServing.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[#2b5b53] bg-[#0f2421] p-10 text-center">
              <p className="text-2xl font-bold text-[#9cb5af]">Stand by for next token</p>
              <p className="mt-2 text-sm text-[#6b8b84]">Please watch this screen and keep your UHID slip ready.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {nowServing.map((r) => {
                const isCalling = r.queueStatus === 'CALLED';
                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl border-2 p-6 transition-all ${
                      isCalling
                        ? 'border-[#f59e0b] bg-[#1e2a12] shadow-lg shadow-amber-900/20'
                        : 'border-[#2b7a6c] bg-[#11312c]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                          isCalling ? 'bg-[#f59e0b] text-[#0a1a18]' : 'bg-[#2b7a6c] text-white'
                        }`}
                      >
                        {isCalling ? 'PLEASE PROCEED' : 'IN CONSULTATION'}
                      </span>
                      <span className="font-mono text-xs text-[#b7cbc6]">
                        {maskPatientLabel(r.patientName, r.patientUhid)}
                      </span>
                    </div>
                    <p className="mt-4 font-mono text-6xl font-bold tabular-nums tracking-tight text-white">
                      #{r.tokenNumber ?? '—'}
                    </p>
                    <p className="mt-3 text-base font-semibold text-[#e4efe9]">{r.doctorName}</p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* UP NEXT & HOLD */}
        <section className="lg:col-span-5 flex flex-col gap-5">
          <div className="rounded-2xl border border-[#1f443e] bg-[#0f2421] p-5 flex-1">
            <div className="mb-3 flex items-center justify-between border-b border-[#1f443e] pb-2">
              <h2 className="text-sm font-bold uppercase tracking-[0.18em] text-[#9ad5c4]">
                Up Next
              </h2>
              <span className="font-mono text-xs text-[#9cb5af]">{upNext.length} waiting</span>
            </div>
            {upNext.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#6b8b84]">No waiting tokens right now.</p>
            ) : (
              <ul className="divide-y divide-[#1a3833]">
                {upNext.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-2xl font-bold tabular-nums text-[#f6cf7f]">
                        #{r.tokenNumber ?? '—'}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">{r.doctorName}</p>
                        <p className="font-mono text-xs text-[#8eaba4]">
                          {maskPatientLabel(r.patientName, r.patientUhid)}
                        </p>
                      </div>
                    </div>
                    {r.priorityReason && (
                      <span className="rounded bg-[#b45309]/30 border border-[#f59e0b]/40 px-2 py-0.5 text-[10px] font-bold uppercase text-[#fcd34d]">
                        Priority
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {onHold.length > 0 && (
            <div className="rounded-xl border border-[#614114] bg-[#21190c] p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
                Temporarily on Hold — Check with Reception
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {onHold.map((r) => (
                  <span key={r.id} className="rounded border border-[#92621d] bg-[#2e220f] px-2.5 py-1 font-mono text-sm font-bold text-[#fde68a]">
                    #{r.tokenNumber} ({maskPatientLabel(r.patientName, r.patientUhid)})
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1f443e] bg-[#0f2a26] px-6 py-2.5 text-xs text-[#9cb5af]">
        <span>Emergency? Please alert the front desk or dial <strong className="text-[#fca5a5]">{settings?.erHotline ?? '108'} / 112</strong></span>
        <span className="font-mono">Last updated: {lastUpdated || '—'} IST</span>
      </footer>
    </div>
  );
}
