import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpCircle,
  BellRing,
  MessageSquare,
  Monitor,
  Plus,
  Printer,
  RefreshCw,
  Stethoscope,
  UserPlus,
  X,
} from 'lucide-react';
import {
  buildWhatsAppLink,
  formatIstDateTime,
  PRIORITY_REASONS,
  type AppointmentDto,
  type HospitalSettingsDto,
  type PatientDto,
  type PriorityReason,
  type QueueStatus,
  type StaffDto,
  type VisitSource,
} from '@vitalcare/shared';
import { ApiError, createIdempotencyKey, opdApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

function todayIstIso(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const STATUS_BADGE: Record<QueueStatus, string> = {
  WAITING: 'op-badge-slate',
  CALLED: 'op-badge-amber',
  IN_CONSULT: 'op-badge-teal',
  HOLD: 'bg-[#fdf4e3] text-[#92400e] border-[#d97706]',
  DONE: 'op-badge-emerald',
  NO_SHOW: 'op-badge-rose',
  CANCELLED: 'bg-[#f5f2ec] text-[#868f8b] border-[#ded9ce]',
};

export function QueuePage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(todayIstIso);
  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [doctors, setDoctors] = useState<StaffDto[]>([]);
  const [settings, setSettings] = useState<HospitalSettingsDto | null>(null);
  const [rows, setRows] = useState<AppointmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Fast Walk-In Modal
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [phoneQuery, setPhoneQuery] = useState('');
  const [matches, setMatches] = useState<PatientDto[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientDto | null>(null);
  const [quickName, setQuickName] = useState('');
  const [quickAge, setQuickAge] = useState('');
  const [quickSex, setQuickSex] = useState<'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN'>('MALE');
  const [quickConsent, setQuickConsent] = useState(false);
  const [walkInDoctorId, setWalkInDoctorId] = useState('');
  const [visitSource, setVisitSource] = useState<VisitSource>('WALK_IN');
  const [scheduledTime, setScheduledTime] = useState(() => {
    const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const roundedMins = Math.ceil(istNow.getUTCMinutes() / 15) * 15;
    istNow.setUTCMinutes(roundedMins, 0, 0);
    return `${String(istNow.getUTCHours()).padStart(2, '0')}:${String(istNow.getUTCMinutes()).padStart(2, '0')}`;
  });
  const [walkInNotes, setWalkInNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey('apt'));

  // Priority Bump Modal
  const [priorityTarget, setPriorityTarget] = useState<AppointmentDto | null>(null);
  const [priorityReason, setPriorityReason] = useState<PriorityReason>('ELDERLY');
  const [priorityNotes, setPriorityNotes] = useState('');

  // Delay Broadcast Modal
  const [showDelay, setShowDelay] = useState(false);
  const [delayMinutes, setDelayMinutes] = useState('30');

  const loadData = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    try {
      const [docs, apts, hosp] = await Promise.all([
        opdApi.staff.doctors(),
        opdApi.appointments.list(
          {
            date,
            ...(doctorFilter ? { doctorId: doctorFilter } : {}),
            ...(statusFilter ? { status: statusFilter as QueueStatus } : {}),
          },
          { background },
        ),
        opdApi.settings.get().catch(() => null),
      ]);
      setDoctors(docs);
      setRows(apts);
      if (hosp) setSettings(hosp);
      setWalkInDoctorId((cur) => cur || docs[0]?.id || '');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load queue' });
    } finally {
      if (!background) setLoading(false);
    }
  }, [date, doctorFilter, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Subtle 30s live sync for shared reception desk (marked background so it does NOT bypass server idle lock)
  useEffect(() => {
    if (!autoRefresh || date !== todayIstIso()) return;
    const id = setInterval(() => void loadData(true), 30_000);
    return () => clearInterval(id);
  }, [autoRefresh, date, loadData]);

  // Handle deep-link from Command Palette or Patient Chart
  useEffect(() => {
    if (params.get('new') !== '1') return;
    setIdemKey(createIdempotencyKey('apt'));
    setShowWalkIn(true);
    const pid = params.get('patientId');
    if (pid) {
      void opdApi.patients
        .detail(pid)
        .then((d) => setSelectedPatient(d.patient))
        .catch(() => {});
    }
    const next = new URLSearchParams(params);
    next.delete('new');
    next.delete('patientId');
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowWalkIn(false);
        setPriorityTarget(null);
        setShowDelay(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Fast phone lookup for family grouping
  useEffect(() => {
    const q = phoneQuery.trim();
    if (!showWalkIn || q.length < 3) {
      setMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      void opdApi.patients.search(q).then(setMatches).catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [phoneQuery, showWalkIn]);

  const counts = useMemo(
    () => ({
      total: rows.length,
      waiting: rows.filter((r) => r.queueStatus === 'WAITING' || r.queueStatus === 'CALLED').length,
      inConsult: rows.filter((r) => r.queueStatus === 'IN_CONSULT').length,
      done: rows.filter((r) => r.queueStatus === 'DONE').length,
      critical: rows.filter((r) => r.hasCriticalVitals).length,
    }),
    [rows],
  );

  const nextWaiting = useMemo(() => rows.find((r) => r.queueStatus === 'WAITING') ?? null, [rows]);

  const handleStatusChange = async (id: string, status: QueueStatus) => {
    try {
      await opdApi.appointments.updateStatus(id, status);
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to update status' });
    }
  };

  const handleWalkInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      let patient = selectedPatient;
      if (!patient) {
        if (!quickName.trim() || !phoneQuery.trim() || !quickAge.trim()) {
          setFeedback({ type: 'err', text: 'Select an existing patient OR enter phone, name, and approx age.' });
          setSaving(false);
          return;
        }
        if (!quickConsent) {
          setFeedback({ type: 'err', text: 'Confirm DPDP Act 2023 patient consent before registering a new walk-in.' });
          setSaving(false);
          return;
        }
        const created = await opdApi.patients.create({
          fullName: quickName.trim(),
          phone: phoneQuery.trim(),
          approxAgeYears: Number(quickAge),
          sex: quickSex,
          allergyState: 'UNVERIFIED',
          allergies: [],
          consentRecorded: true,
        });
        patient = created.patient;
      }

      const [hh, mm] = scheduledTime.split(':').map(Number);
      const safeH = Number.isFinite(hh) ? hh : 9;
      const safeM = Number.isFinite(mm) ? mm : 0;
      const localDate = new Date(`${date}T${String(safeH).padStart(2, '0')}:${String(safeM).padStart(2, '0')}:00+05:30`);
      const apt = await opdApi.appointments.create(
        {
          doctorId: walkInDoctorId,
          patientId: patient.id,
          scheduledAt: localDate.toISOString(),
          durationMinutes: 15,
          visitSource,
          notes: walkInNotes.trim() || undefined,
        },
        idemKey,
      );
      setShowWalkIn(false);
      setSelectedPatient(null);
      setPhoneQuery('');
      setQuickName('');
      setQuickAge('');
      setQuickConsent(false);
      setWalkInNotes('');
      setIdemKey(createIdempotencyKey('apt'));
      setFeedback({
        type: 'ok',
        text: `Token #${apt.tokenNumber} issued for ${apt.patientName} (${apt.patientUhid}) with ${apt.doctorName}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Could not create appointment',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBumpPriority = async (e: FormEvent) => {
    e.preventDefault();
    if (!priorityTarget) return;
    try {
      await opdApi.appointments.bumpPriority(priorityTarget.id, {
        priorityReason,
        notes: priorityNotes.trim() || undefined,
      });
      setPriorityTarget(null);
      setPriorityNotes('');
      setFeedback({ type: 'ok', text: `Priority elevated (${priorityReason}).` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to bump priority' });
    }
  };

  const pendingForDelay = rows.filter((r) => ['WAITING', 'CALLED', 'HOLD'].includes(r.queueStatus) && r.patientPhone);

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-[#17201e]">OPD Token Queue</h1>
          <p className="text-xs text-[#58635f]">
            Live daily queue • Double-booking locked at DB level • {user?.role} view • Auto-refresh {autoRefresh ? '30s' : 'paused'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {nextWaiting && (
            <button
              type="button"
              onClick={() => void handleStatusChange(nextWaiting.id, 'CALLED')}
              className="op-btn-secondary !border-[#d97706] !bg-[#fdf4e3] !text-[#92400e] hover:!bg-[#fae6c2]"
            >
              <BellRing className="h-3.5 w-3.5" />
              Call Next (#{nextWaiting.tokenNumber})
            </button>
          )}
          <Link to="/board" className="op-btn-secondary">
            <Monitor className="h-3.5 w-3.5" />
            TV Board
          </Link>
          <button type="button" onClick={() => setShowDelay(true)} className="op-btn-secondary">
            Delay Notify ({pendingForDelay.length})
          </button>
          <button type="button" onClick={() => window.print()} className="op-btn-secondary">
            <Printer className="h-3.5 w-3.5" />
            Print Manifest
          </button>
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className="op-btn-secondary !px-2.5"
            title={autoRefresh ? 'Pause 30s auto-refresh' : 'Resume 30s auto-refresh'}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setIdemKey(createIdempotencyKey('apt'));
              setShowWalkIn(true);
            }}
            className="op-btn-primary"
          >
            <Plus className="h-3.5 w-3.5" />
            New Walk-In / Booking
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`no-print flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440]'
              : 'border-[#f2b8b5] bg-[#fef0ee] text-[#912018]'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-2 cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="no-print grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {[
          { label: 'Total Tokens', value: counts.total, cls: 'text-[#17201e]' },
          { label: 'Waiting / Called', value: counts.waiting, cls: 'text-[#b45309]' },
          { label: 'In Consult', value: counts.inConsult, cls: 'text-[#0f5c52]' },
          { label: 'Completed', value: counts.done, cls: 'text-[#0d5440]' },
          { label: 'Critical Vitals', value: counts.critical, cls: 'text-[#b42318]' },
        ].map((k) => (
          <div key={k.label} className="op-card px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#58635f]">{k.label}</p>
            <p className={`mt-0.5 text-2xl font-bold tabular-nums ${k.cls}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="no-print op-card flex flex-wrap items-center gap-2.5 p-3">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="op-input !w-auto font-mono" />
        <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="op-input !w-auto">
          <option value="">All Doctors</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>{d.fullName}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="op-input !w-auto">
          <option value="">All Statuses</option>
          {(['WAITING', 'CALLED', 'IN_CONSULT', 'HOLD', 'DONE', 'NO_SHOW', 'CANCELLED'] as QueueStatus[]).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Printable Header (visible only when printing) */}
      <div className="hidden print:block mb-4 border-b-2 border-slate-900 pb-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold">{settings?.name ?? 'VitalCare Hospital'} — Daily OPD Manifest ({date})</h2>
            <p className="text-[11px]">{settings?.address ?? ''}</p>
            <p className="text-[11px]">Phone: {settings?.phone ?? '—'} • ER: {settings?.erHotline ?? '108'}</p>
          </div>
          <div className="text-right text-[10px] tabular-nums">
            <p className="font-semibold">Total Tokens: {rows.length}</p>
            {doctorFilter && (
              <p>Doctor: {doctors.find((d) => d.id === doctorFilter)?.fullName ?? 'Filtered'}</p>
            )}
            <p>Printed: {formatIstDateTime(new Date().toISOString())}</p>
          </div>
        </div>
        <p className="mt-1 text-[10px]">Offline / broadband-drop continuity sheet — shred after end-of-day reconciliation.</p>
      </div>

      {/* Queue Table */}
      <div className="op-card overflow-x-auto print:overflow-visible">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#e5dfd3] bg-[#faf8f4] text-[10px] font-bold uppercase tracking-wider text-[#58635f]">
            <tr>
              <th className="px-3 py-2.5">Token</th>
              <th className="px-3 py-2.5">Patient (3-ID)</th>
              <th className="px-3 py-2.5">Allergy</th>
              <th className="px-3 py-2.5">Doctor</th>
              <th className="px-3 py-2.5">Slot (IST)</th>
              <th className="px-3 py-2.5">Source</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="no-print px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eee9de]">
            {loading ? (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-[#58635f]">Loading queue…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-[#58635f]">No tokens queued for {date}.</td></tr>
            ) : (
              rows.map((r) => {
                const waUrl = r.patientPhone
                  ? buildWhatsAppLink(
                      r.patientPhone,
                      `Token #${r.tokenNumber} confirmed with ${r.doctorName} on ${r.queueDate} (${formatIstDateTime(r.scheduledAt)}). UHID: ${r.patientUhid}.`,
                    )
                  : null;
                return (
                  <tr key={r.id} className={r.hasCriticalVitals ? 'bg-[#fef0ee]' : 'hover:bg-[#faf8f4]'}>
                    <td className="px-3 py-2.5 font-bold tabular-nums text-[#17201e]">
                      #{r.tokenNumber ?? '—'}
                      {r.hasCriticalVitals && (
                        <span title={r.criticalFlags.join(', ')} className="ml-1 inline-flex items-center text-[#b42318]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link to={`/patients?id=${r.patientId}`} className="font-semibold text-[#0f5c52] hover:underline">
                        {r.patientName}
                      </Link>
                      <div className="text-[11px] tabular-nums text-[#58635f]">
                        {r.patientUhid} • {r.patientAgeLabel}/{r.patientSex[0]} • {r.patientPhone ?? 'No phone'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {r.patientAllergyState === 'ALLERGIC' ? (
                        <span className="op-badge-rose !py-0 !px-1.5 !text-[10px]">
                          {r.patientAllergies.join(', ')}
                        </span>
                      ) : r.patientAllergyState === 'NKDA' ? (
                        <span className="text-[11px] text-[#0d5440] font-semibold">NKDA</span>
                      ) : (
                        <span className="text-[11px] text-[#92400e] font-semibold">Unverified</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[#24302c]">{r.doctorName}</td>
                    <td className="px-3 py-2.5 tabular-nums text-[#24302c]">{formatIstDateTime(r.scheduledAt)}</td>
                    <td className="px-3 py-2.5">
                      <span className="op-badge-slate !text-[10px]">
                        {r.priorityReason ? `PRIORITY: ${r.priorityReason}` : r.visitSource}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE[r.queueStatus]}`}>
                        {r.queueStatus}
                      </span>
                    </td>
                    <td className="no-print px-3 py-2.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        {r.queueStatus === 'WAITING' && (
                          <button type="button" onClick={() => void handleStatusChange(r.id, 'CALLED')} className="op-btn-secondary !px-2 !py-1 !text-[11px]">
                            Call
                          </button>
                        )}
                        {(r.queueStatus === 'WAITING' || r.queueStatus === 'CALLED') && (
                          <button type="button" onClick={() => void handleStatusChange(r.id, 'HOLD')} className="op-btn-secondary !px-2 !py-1 !text-[11px]">
                            Hold
                          </button>
                        )}
                        {r.queueStatus === 'HOLD' && (
                          <button type="button" onClick={() => void handleStatusChange(r.id, 'WAITING')} className="op-btn-secondary !px-2 !py-1 !text-[11px]">
                            Re-Queue
                          </button>
                        )}
                        {!['DONE', 'CANCELLED', 'NO_SHOW'].includes(r.queueStatus) && (
                          <button
                            type="button"
                            onClick={() => setPriorityTarget(r)}
                            className="op-btn-secondary !px-1.5 !py-1"
                            title="Bump priority"
                          >
                            <ArrowUpCircle className="h-3.5 w-3.5 text-[#b45309]" />
                          </button>
                        )}
                        {(user?.role === 'DOCTOR' || user?.role === 'ADMIN') && (
                          <Link to={`/doctor?appointmentId=${r.id}`} className="op-btn-primary !px-2 !py-1 !text-[11px]">
                            <Stethoscope className="h-3 w-3" />
                            OPD
                          </Link>
                        )}
                        {waUrl && (
                          <a href={waUrl} target="_blank" rel="noreferrer" className="op-btn-secondary !px-1.5 !py-1" title="Send WhatsApp token link">
                            <MessageSquare className="h-3.5 w-3.5 text-[#0d5440]" />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Walk-In / Booking Modal */}
      {showWalkIn && (
        <div
          className="no-print fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowWalkIn(false); }}
        >
          <div className="op-card w-full max-w-lg p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e5dfd3] pb-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#17201e]">
                <UserPlus className="h-4 w-4 text-[#0f5c52]" />
                Fast Walk-In / Appointment (≤ 15s)
              </h2>
              <button type="button" onClick={() => setShowWalkIn(false)} className="cursor-pointer text-[#58635f]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleWalkInSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#24302c]">1. Lookup Phone / Name / UHID</label>
                <input
                  type="text"
                  autoFocus
                  value={phoneQuery}
                  onChange={(e) => {
                    setPhoneQuery(e.target.value);
                    setSelectedPatient(null);
                  }}
                  placeholder="+91 98765 43210"
                  className="op-input"
                />
                {matches.length > 0 && !selectedPatient && (
                  <div className="mt-1.5 max-h-32 overflow-y-auto rounded-md border border-[#ded9ce] divide-y divide-[#eee9de]">
                    {matches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedPatient(m)}
                        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-[#eaf3f0] cursor-pointer"
                      >
                        <span className="font-semibold text-[#17201e]">{m.fullName}</span>
                        <span className="tabular-nums text-[#58635f]">{m.uhid} • {m.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedPatient ? (
                <div className="flex items-center justify-between rounded-md border border-[#9cc7bd] bg-[#eaf3f0] px-3 py-2 text-xs">
                  <div>
                    <p className="font-bold text-[#0f2a26]">{selectedPatient.fullName}</p>
                    <p className="text-[#0f5c52] tabular-nums">{selectedPatient.uhid} • {selectedPatient.phone ?? 'No phone'}</p>
                  </div>
                  <button type="button" onClick={() => setSelectedPatient(null)} className="text-xs font-semibold underline cursor-pointer">
                    Change
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 rounded-md border border-[#ded9ce] bg-[#faf8f4] p-2.5">
                  <div className="col-span-3 text-[10px] font-bold uppercase text-[#58635f]">
                    Or New Family Member / Walk-In
                  </div>
                  <input type="text" placeholder="Full Name" value={quickName} onChange={(e) => setQuickName(e.target.value)} className="op-input col-span-3 sm:col-span-1" />
                  <input type="number" min={0} max={130} placeholder="Age (yrs)" value={quickAge} onChange={(e) => setQuickAge(e.target.value)} className="op-input tabular-nums" />
                  <select value={quickSex} onChange={(e) => setQuickSex(e.target.value as typeof quickSex)} className="op-input">
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <label className="col-span-3 flex items-start gap-2 text-[11px] leading-snug text-[#24302c] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={quickConsent}
                      onChange={(e) => setQuickConsent(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 accent-[#0f5c52]"
                    />
                    <span>
                      <strong>DPDP Act 2023 Consent:</strong> Patient/guardian informed for OPD care &amp; billing records.
                    </span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#24302c]">Doctor</label>
                  <select required value={walkInDoctorId} onChange={(e) => setWalkInDoctorId(e.target.value)} className="op-input">
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.fullName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#24302c]">Time (IST)</label>
                  <input type="time" required value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} className="op-input tabular-nums" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#24302c]">Visit Type</label>
                  <select value={visitSource} onChange={(e) => setVisitSource(e.target.value as VisitSource)} className="op-input">
                    <option value="WALK_IN">Walk-In</option>
                    <option value="BOOKED">Booked</option>
                    <option value="FOLLOW_UP">Follow-Up</option>
                    <option value="PRIORITY">Priority</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#24302c]">Notes</label>
                  <input type="text" value={walkInNotes} onChange={(e) => setWalkInNotes(e.target.value)} placeholder="Optional" className="op-input" />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#e5dfd3] pt-3">
                <button type="button" onClick={() => setShowWalkIn(false)} className="op-btn-secondary">Cancel</button>
                <button type="submit" disabled={saving} className="op-btn-primary">
                  {saving ? 'Issuing Token…' : 'Issue Token'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Priority Bump Modal */}
      {priorityTarget && (
        <div
          className="no-print fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setPriorityTarget(null); }}
        >
          <form onSubmit={handleBumpPriority} className="op-card w-full max-w-sm space-y-3 p-5 shadow-xl">
            <h2 className="text-sm font-bold text-[#17201e]">Bump Priority — Token #{priorityTarget.tokenNumber}</h2>
            <p className="text-xs text-[#58635f]">{priorityTarget.patientName} ({priorityTarget.patientUhid})</p>
            <select value={priorityReason} onChange={(e) => setPriorityReason(e.target.value as PriorityReason)} className="op-input">
              {PRIORITY_REASONS.map((pr) => <option key={pr} value={pr}>{pr}</option>)}
            </select>
            <input type="text" value={priorityNotes} onChange={(e) => setPriorityNotes(e.target.value)} placeholder="Reason note (logged in audit)" className="op-input" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPriorityTarget(null)} className="op-btn-secondary">Cancel</button>
              <button type="submit" className="op-btn-primary">Elevate</button>
            </div>
          </form>
        </div>
      )}

      {/* Delay Broadcast Modal */}
      {showDelay && (
        <div
          className="no-print fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowDelay(false); }}
        >
          <div className="op-card w-full max-w-md space-y-3 p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#17201e]">Doctor Delay — 1-Click WhatsApp Notify</h2>
              <button type="button" onClick={() => setShowDelay(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span>Delay minutes:</span>
              <input type="number" min={10} max={240} value={delayMinutes} onChange={(e) => setDelayMinutes(e.target.value)} className="op-input !w-20 tabular-nums" />
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-[#eee9de] rounded-md border border-[#ded9ce]">
              {pendingForDelay.length === 0 ? (
                <p className="p-3 text-xs text-[#58635f]">No waiting patients with phone numbers.</p>
              ) : (
                pendingForDelay.map((r) => {
                  const url = buildWhatsAppLink(
                    r.patientPhone!,
                    `Update from ${settings?.name ?? 'VitalCare Hospital'}: ${r.doctorName} is running approx ${delayMinutes} minutes late. Your Token #${r.tokenNumber} remains confirmed.`,
                  );
                  return (
                    <div key={r.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span><strong>#{r.tokenNumber}</strong> {r.patientName}</span>
                      {url && (
                        <a href={url} target="_blank" rel="noreferrer" className="op-btn-secondary !px-2 !py-1 !text-[11px]">
                          Send WhatsApp
                        </a>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
