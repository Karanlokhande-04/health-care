import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpCircle,
  MessageSquare,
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
  WAITING: 'bg-slate-100 text-slate-700 border-slate-300',
  CALLED: 'bg-amber-50 text-amber-800 border-amber-300',
  IN_CONSULT: 'bg-teal-50 text-teal-800 border-teal-300',
  HOLD: 'bg-amber-100 text-amber-900 border-amber-400',
  DONE: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  NO_SHOW: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-400 border-slate-200',
};

export function QueuePage() {
  const { user } = useAuth();
  const [date, setDate] = useState(todayIstIso);
  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [doctors, setDoctors] = useState<StaffDto[]>([]);
  const [rows, setRows] = useState<AppointmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Fast Walk-In Modal
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [phoneQuery, setPhoneQuery] = useState('');
  const [matches, setMatches] = useState<PatientDto[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientDto | null>(null);
  const [quickName, setQuickName] = useState('');
  const [quickAge, setQuickAge] = useState('');
  const [quickSex, setQuickSex] = useState<'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN'>('MALE');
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

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docs, apts] = await Promise.all([
        opdApi.staff.doctors(),
        opdApi.appointments.list({
          date,
          ...(doctorFilter ? { doctorId: doctorFilter } : {}),
          ...(statusFilter ? { status: statusFilter as QueueStatus } : {}),
        }),
      ]);
      setDoctors(docs);
      setRows(apts);
      setWalkInDoctorId((cur) => cur || docs[0]?.id || '');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load queue' });
    } finally {
      setLoading(false);
    }
  }, [date, doctorFilter, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  const counts = useMemo(() => {
    const c = { total: rows.length, waiting: 0, inConsult: 0, done: 0, critical: 0 };
    for (const r of rows) {
      if (r.queueStatus === 'WAITING' || r.queueStatus === 'CALLED') c.waiting += 1;
      if (r.queueStatus === 'IN_CONSULT') c.inConsult += 1;
      if (r.queueStatus === 'DONE') c.done += 1;
      if (r.hasCriticalVitals) c.critical += 1;
    }
    return c;
  }, [rows]);

  const handleStatusChange = async (id: string, next: QueueStatus) => {
    try {
      await opdApi.appointments.updateStatus(id, next);
      setFeedback({ type: 'ok', text: `Queue status updated to ${next.replace('_', ' ')}.` });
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
        idemKey
      );
      setShowWalkIn(false);
      setSelectedPatient(null);
      setPhoneQuery('');
      setQuickName('');
      setQuickAge('');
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
          <h1 className="text-lg font-bold text-slate-900">OPD Token Queue</h1>
          <p className="text-xs text-slate-500">Live daily queue • Double-booking locked at DB level • {user?.role} view</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShowDelay(true)} className="op-btn-secondary">
            Delay Notify ({pendingForDelay.length})
          </button>
          <button type="button" onClick={() => window.print()} className="op-btn-secondary">
            <Printer className="h-3.5 w-3.5" />
            Print Manifest
          </button>
          <button type="button" onClick={() => void loadData()} className="op-btn-secondary" aria-label="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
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
          className={`no-print flex items-center justify-between rounded border px-3 py-2 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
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
          { label: 'Total Tokens', value: counts.total, cls: 'text-slate-900' },
          { label: 'Waiting / Called', value: counts.waiting, cls: 'text-amber-700' },
          { label: 'In Consult', value: counts.inConsult, cls: 'text-teal-700' },
          { label: 'Completed', value: counts.done, cls: 'text-emerald-700' },
          { label: 'Critical Vitals', value: counts.critical, cls: 'text-rose-700' },
        ].map((k) => (
          <div key={k.label} className="op-card px-3 py-2">
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">{k.label}</p>
            <p className={`mt-0.5 text-xl font-bold tabular-nums ${k.cls}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="no-print op-card flex flex-wrap items-center gap-2.5 p-3">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="op-input !w-auto" />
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
      <div className="hidden print:block mb-4 border-b border-slate-400 pb-2">
        <h2 className="text-base font-bold">VitalCare Hospital — Daily OPD Manifest ({date})</h2>
        <p className="text-xs">Backup sheet for offline/broadband drop continuity • Total Tokens: {rows.length}</p>
      </div>

      {/* Queue Table */}
      <div className="op-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-3 py-2">Token</th>
              <th className="px-3 py-2">Patient (3-ID)</th>
              <th className="px-3 py-2">Allergy</th>
              <th className="px-3 py-2">Doctor</th>
              <th className="px-3 py-2">Slot (IST)</th>
              <th className="px-3 py-2">Source</th>
              <th className="px-3 py-2">Status</th>
              <th className="no-print px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">Loading queue…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">No tokens queued for {date}.</td></tr>
            ) : (
              rows.map((r) => {
                const waUrl = r.patientPhone
                  ? buildWhatsAppLink(
                      r.patientPhone,
                      `Token #${r.tokenNumber} confirmed with ${r.doctorName} on ${r.queueDate} (${formatIstDateTime(r.scheduledAt)}). UHID: ${r.patientUhid}.`
                    )
                  : null;
                return (
                  <tr key={r.id} className={r.hasCriticalVitals ? 'bg-rose-50/70' : 'hover:bg-slate-50'}>
                    <td className="px-3 py-2.5 font-bold tabular-nums text-slate-900">
                      #{r.tokenNumber ?? '—'}
                      {r.hasCriticalVitals && (
                        <span title={r.criticalFlags.join(', ')} className="ml-1 inline-flex items-center text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link to={`/patients?id=${r.patientId}`} className="font-semibold text-teal-800 hover:underline">
                        {r.patientName}
                      </Link>
                      <div className="text-[11px] tabular-nums text-slate-500">
                        {r.patientUhid} • {r.patientAgeLabel}/{r.patientSex[0]} • {r.patientPhone ?? 'No phone'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {r.patientAllergyState === 'ALLERGIC' ? (
                        <span className="rounded border border-rose-300 bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                          {r.patientAllergies.join(', ')}
                        </span>
                      ) : r.patientAllergyState === 'NKDA' ? (
                        <span className="text-[11px] text-emerald-700 font-medium">NKDA</span>
                      ) : (
                        <span className="text-[11px] text-amber-700 font-medium">Unverified</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{r.doctorName}</td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-700">{formatIstDateTime(r.scheduledAt)}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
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
                            <ArrowUpCircle className="h-3.5 w-3.5 text-amber-700" />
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
                            <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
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
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="op-card w-full max-w-lg p-5 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <UserPlus className="h-4 w-4 text-teal-700" />
                Fast Walk-In / Appointment (≤ 15s)
              </h2>
              <button type="button" onClick={() => setShowWalkIn(false)} className="cursor-pointer text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleWalkInSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">1. Lookup Phone / Name / UHID</label>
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
                  <div className="mt-1.5 max-h-32 overflow-y-auto rounded border border-slate-200 divide-y divide-slate-100">
                    {matches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedPatient(m)}
                        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-teal-50 cursor-pointer"
                      >
                        <span className="font-semibold text-slate-900">{m.fullName}</span>
                        <span className="tabular-nums text-slate-500">{m.uhid} • {m.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedPatient ? (
                <div className="flex items-center justify-between rounded border border-teal-300 bg-teal-50 px-3 py-2 text-xs">
                  <div>
                    <p className="font-bold text-teal-900">{selectedPatient.fullName}</p>
                    <p className="text-teal-700 tabular-nums">{selectedPatient.uhid} • {selectedPatient.phone ?? 'No phone'}</p>
                  </div>
                  <button type="button" onClick={() => setSelectedPatient(null)} className="text-xs font-semibold underline cursor-pointer">
                    Change
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="col-span-3 text-[10px] font-bold uppercase text-slate-500">
                    Or New Family Member / Walk-In
                  </div>
                  <input type="text" placeholder="Full Name" value={quickName} onChange={(e) => setQuickName(e.target.value)} className="op-input col-span-3 sm:col-span-1" />
                  <input type="number" min={0} max={130} placeholder="Age (yrs)" value={quickAge} onChange={(e) => setQuickAge(e.target.value)} className="op-input" />
                  <select value={quickSex} onChange={(e) => setQuickSex(e.target.value as typeof quickSex)} className="op-input">
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Doctor</label>
                  <select required value={walkInDoctorId} onChange={(e) => setWalkInDoctorId(e.target.value)} className="op-input">
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.fullName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Time (IST)</label>
                  <input type="time" required value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} className="op-input tabular-nums" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Visit Type</label>
                  <select value={visitSource} onChange={(e) => setVisitSource(e.target.value as VisitSource)} className="op-input">
                    <option value="WALK_IN">Walk-In</option>
                    <option value="BOOKED">Booked</option>
                    <option value="FOLLOW_UP">Follow-Up</option>
                    <option value="PRIORITY">Priority</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Notes</label>
                  <input type="text" value={walkInNotes} onChange={(e) => setWalkInNotes(e.target.value)} placeholder="Optional" className="op-input" />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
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
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleBumpPriority} className="op-card w-full max-w-sm space-y-3 p-5 shadow-lg">
            <h2 className="text-sm font-bold text-slate-900">Bump Priority — Token #{priorityTarget.tokenNumber}</h2>
            <p className="text-xs text-slate-500">{priorityTarget.patientName} ({priorityTarget.patientUhid})</p>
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
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="op-card w-full max-w-md space-y-3 p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Doctor Delay — 1-Click WhatsApp Notify</h2>
              <button type="button" onClick={() => setShowDelay(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span>Delay minutes:</span>
              <input type="number" min={10} max={240} value={delayMinutes} onChange={(e) => setDelayMinutes(e.target.value)} className="op-input !w-20 tabular-nums" />
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded border border-slate-200">
              {pendingForDelay.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">No waiting patients with phone numbers.</p>
              ) : (
                pendingForDelay.map((r) => {
                  const url = buildWhatsAppLink(
                    r.patientPhone!,
                    `Update from VitalCare Hospital: ${r.doctorName} is running approx ${delayMinutes} minutes late. Your Token #${r.tokenNumber} remains confirmed.`
                  );
                  return (
                    <div key={r.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span>#{r.tokenNumber} {r.patientName}</span>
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
