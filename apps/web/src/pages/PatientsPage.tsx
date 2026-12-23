import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, AlertTriangle, Calendar, Plus, Siren, UserPlus, X } from 'lucide-react';
import {
  ALLERGY_STATES,
  formatInr,
  formatIstDateTime,
  SEX_OPTIONS,
  type AllergyState,
  type AppointmentDto,
  type EncounterDto,
  type InvoiceDto,
  type PatientDto,
  type Sex,
  type VitalsDto,
} from '@vitalcare/shared';
import { ApiError, opdApi } from '@/lib/api';

export function PatientsPage() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [patients, setPatients] = useState<PatientDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Selected Chart
  const [chart, setChart] = useState<{
    patient: PatientDto;
    appointments: AppointmentDto[];
    vitals: VitalsDto[];
    encounters: EncounterDto[];
    invoices: InvoiceDto[];
  } | null>(null);

  // Create Patient Modal
  const [showCreate, setShowCreate] = useState(false);
  const [isUnknown, setIsUnknown] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [approxAge, setApproxAge] = useState('');
  const [sex, setSex] = useState<Sex>('MALE');
  const [allergyState, setAllergyState] = useState<AllergyState>('UNVERIFIED');
  const [allergiesText, setAllergiesText] = useState('');
  const [consentRecorded, setConsentRecorded] = useState(false);
  const [duplicates, setDuplicates] = useState<PatientDto[]>([]);

  // Edit Modal
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAllergyState, setEditAllergyState] = useState<AllergyState>('UNVERIFIED');
  const [editAllergies, setEditAllergies] = useState('');
  const [editReason, setEditReason] = useState('');

  const openCreateModal = useCallback((unknown: boolean) => {
    setIsUnknown(unknown);
    setSex(unknown ? 'UNKNOWN' : 'MALE');
    setConsentRecorded(false);
    setDuplicates([]);
    setShowCreate(true);
  }, []);

  const loadPatients = useCallback(async (q: string) => {
    setLoading(true);
    try {
      setPatients(await opdApi.patients.search(q));
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load patients' });
    } finally {
      setLoading(false);
    }
  }, []);

  const openChart = useCallback(async (id: string) => {
    try {
      const detail = await opdApi.patients.detail(id);
      setChart(detail);
      setEditName(detail.patient.fullName);
      setEditAllergyState(detail.patient.allergyState);
      setEditAllergies(detail.patient.allergies.join(', '));
      setEditReason('');
      setEditing(false);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load patient chart' });
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPatients(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [loadPatients, query]);

  useEffect(() => {
    const id = params.get('id');
    if (id) void openChart(id);
    if (params.get('emergency') === '1') {
      openCreateModal(true);
      const next = new URLSearchParams(params);
      next.delete('emergency');
      setParams(next, { replace: true });
    }
  }, [params, openChart, openCreateModal, setParams]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCreate(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!showCreate || isUnknown || (!phone.trim() && !fullName.trim())) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      void opdApi.patients.duplicates(phone.trim(), fullName.trim()).then(setDuplicates).catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [phone, fullName, showCreate, isUnknown]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const parsedAllergies =
        allergyState === 'ALLERGIC'
          ? allergiesText.split(',').map((s) => s.trim()).filter(Boolean)
          : [];
      const res = await opdApi.patients.create({
        fullName: fullName.trim() || 'Unknown Emergency Patient',
        ...(isUnknown ? { isUnknownEmergency: true } : { phone: phone.trim() }),
        approxAgeYears: Number(approxAge || 30),
        sex,
        allergyState,
        allergies: parsedAllergies,
        consentRecorded: isUnknown ? false : consentRecorded,
      });
      setShowCreate(false);
      setFullName('');
      setPhone('');
      setApproxAge('');
      setAllergiesText('');
      setAllergyState('UNVERIFIED');
      setConsentRecorded(false);
      setIsUnknown(false);
      setFeedback({
        type: 'ok',
        text: `Registered ${res.patient.fullName} (${res.patient.uhid})${
          res.potentialDuplicates.length > 0 ? ` — Note: ${res.potentialDuplicates.length} family/matching record(s) share phone/name.` : ''
        }`,
      });
      await loadPatients(query);
      await openChart(res.patient.id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Failed to register' });
    }
  };

  const handleEditSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!chart) return;
    try {
      await opdApi.patients.update(chart.patient.id, {
        fullName: editName.trim(),
        allergyState: editAllergyState,
        allergies:
          editAllergyState === 'ALLERGIC'
            ? editAllergies.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
        reason: editReason.trim(),
      });
      setFeedback({ type: 'ok', text: 'Patient updated & recorded in audit log.' });
      await openChart(chart.patient.id);
      await loadPatients(query);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Update failed' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-[#17201e]">Patient Registry</h1>
          <p className="text-xs text-[#58635f]">UHID primary key • Family members can share one +91 phone • Full vitals &amp; visit ledger</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => openCreateModal(true)} className="op-btn-danger">
            <Siren className="h-3.5 w-3.5" />
            Unknown Emergency
          </button>
          <button type="button" onClick={() => openCreateModal(false)} className="op-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            Register Patient
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440]'
              : 'border-[#f2b8b5] bg-[#fef0ee] text-[#912018]'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* List */}
        <div className="op-card lg:col-span-4 flex flex-col">
          <div className="border-b border-[#e5dfd3] p-2.5">
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
              }}
              placeholder="Search UHID, +91 phone, or name…"
              className="op-input"
            />
          </div>
          <div className="max-h-[70vh] divide-y divide-[#eee9de] overflow-y-auto">
            {loading ? (
              <p className="p-6 text-center text-xs text-[#58635f]">Searching…</p>
            ) : patients.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#58635f]">No patients found.</p>
            ) : (
              patients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void openChart(p.id)}
                  className={`flex w-full items-start justify-between px-3 py-2.5 text-left text-xs hover:bg-[#faf8f4] cursor-pointer ${
                    chart?.patient.id === p.id ? 'bg-[#eaf3f0] border-l-2 border-[#0f5c52]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#17201e]">{p.fullName}</p>
                    <p className="tabular-nums text-[11px] text-[#58635f]">
                      {p.uhid} • {p.phone ?? 'No phone'} • {p.approxAgeYears ?? '—'}y/{p.sex[0]}
                    </p>
                  </div>
                  {p.allergyState === 'ALLERGIC' && (
                    <span className="op-badge-rose !py-0 !px-1.5 !text-[10px]">ALLERGY</span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chart */}
        <div className="op-card lg:col-span-8 p-4 sm:p-5">
          {!chart ? (
            <p className="py-16 text-center text-xs text-[#58635f]">
              Select a patient to view chart, allergies, vitals history, appointments, signed encounters &amp; receipts.
            </p>
          ) : (
            <div className="space-y-5">
              {/* Sticky 3-ID Banner */}
              <div className="rounded-lg border border-[#d6d0c4] bg-[#faf8f4] p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold tracking-tight text-[#17201e]">{chart.patient.fullName}</h2>
                    <p className="text-xs tabular-nums text-[#58635f]">
                      UHID: <strong className="text-[#17201e]">{chart.patient.uhid}</strong> • {chart.patient.approxAgeYears ?? '—'}y/{chart.patient.sex} • Phone: {chart.patient.phone ?? 'None'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Link
                      to={`/queue?new=1&patientId=${chart.patient.id}`}
                      className="op-btn-primary !py-1 !px-2.5 !text-[11px]"
                    >
                      <UserPlus className="h-3 w-3" /> Issue Token
                    </Link>
                    <button type="button" onClick={() => setEditing((v) => !v)} className="op-btn-secondary !py-1 !px-2.5 !text-[11px]">
                      {editing ? 'Cancel Edit' : 'Edit Demographics'}
                    </button>
                  </div>
                </div>

                {/* Allergy Strip */}
                <div
                  className={`mt-2.5 rounded-md border px-2.5 py-1.5 text-xs font-bold ${
                    chart.patient.allergyState === 'ALLERGIC'
                      ? 'border-[#d9534f] bg-[#fef0ee] text-[#912018]'
                      : chart.patient.allergyState === 'NKDA'
                        ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440]'
                        : 'border-[#ecc88e] bg-[#fdf4e3] text-[#92400e]'
                  }`}
                >
                  Allergies:{' '}
                  {chart.patient.allergyState === 'ALLERGIC'
                    ? chart.patient.allergies.join(', ')
                    : chart.patient.allergyState === 'NKDA'
                      ? 'NKDA (No Known Drug Allergies verified)'
                      : 'UNVERIFIED — Ask patient before prescribing!'}
                </div>
              </div>

              {editing && (
                <form onSubmit={handleEditSave} className="space-y-2.5 rounded-md border border-[#ded9ce] bg-white p-3.5">
                  <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className="op-input" placeholder="Full Name" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={editAllergyState} onChange={(e) => setEditAllergyState(e.target.value as AllergyState)} className="op-input">
                      {ALLERGY_STATES.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <input
                      type="text"
                      disabled={editAllergyState !== 'ALLERGIC'}
                      value={editAllergies}
                      onChange={(e) => setEditAllergies(e.target.value)}
                      placeholder="Comma-separated allergies"
                      className="op-input"
                    />
                  </div>
                  <input type="text" required minLength={3} value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="Mandatory reason (saved in audit log)" className="op-input" />
                  <button type="submit" className="op-btn-primary">Save Audited Change</button>
                </form>
              )}

              {/* Vitals History */}
              <div>
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#58635f]">
                  <Activity className="h-3.5 w-3.5 text-[#0f5c52]" /> Vitals History ({chart.vitals.length})
                </h3>
                <div className="mt-1.5 overflow-x-auto rounded-md border border-[#e5dfd3]">
                  {chart.vitals.length === 0 ? (
                    <p className="p-3 text-xs text-[#6e7975]">No vitals recorded yet.</p>
                  ) : (
                    <table className="w-full text-left text-[11px] tabular-nums">
                      <thead className="bg-[#faf8f4] text-[10px] uppercase text-[#58635f]">
                        <tr>
                          <th className="px-2.5 py-1.5">Recorded</th>
                          <th className="px-2.5 py-1.5">BP</th>
                          <th className="px-2.5 py-1.5">Pulse</th>
                          <th className="px-2.5 py-1.5">SpO2</th>
                          <th className="px-2.5 py-1.5">Temp</th>
                          <th className="px-2.5 py-1.5">Wt</th>
                          <th className="px-2.5 py-1.5">Alert</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eee9de]">
                        {chart.vitals.slice(0, 8).map((v) => (
                          <tr key={v.id} className={v.isCritical ? 'bg-[#fef0ee]' : ''}>
                            <td className="px-2.5 py-1.5 whitespace-nowrap text-[#58635f]">{formatIstDateTime(v.recordedAt)}</td>
                            <td className="px-2.5 py-1.5 font-semibold">{v.systolic ?? '—'}/{v.diastolic ?? '—'}</td>
                            <td className="px-2.5 py-1.5">{v.pulse ?? '—'}</td>
                            <td className="px-2.5 py-1.5">{v.spo2 ?? '—'}%</td>
                            <td className="px-2.5 py-1.5">{v.tempF ?? '—'}°F</td>
                            <td className="px-2.5 py-1.5">{v.weightKg ?? '—'}kg</td>
                            <td className="px-2.5 py-1.5 font-sans">
                              {v.isCritical ? (
                                <span className="font-bold text-[#912018]">{v.criticalFlags.join(', ')}</span>
                              ) : (
                                <span className="text-[#0d5440]">Normal</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Appointments History */}
              <div>
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#58635f]">
                  <Calendar className="h-3.5 w-3.5 text-[#0f5c52]" /> OPD Visits &amp; Tokens ({chart.appointments.length})
                </h3>
                <div className="mt-1.5 space-y-1.5">
                  {chart.appointments.length === 0 ? (
                    <p className="text-xs text-[#6e7975]">No visits booked yet.</p>
                  ) : (
                    chart.appointments.slice(0, 8).map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e5dfd3] px-3 py-2 text-xs">
                        <span className="tabular-nums">
                          <strong>#{a.tokenNumber ?? '—'}</strong> • {formatIstDateTime(a.scheduledAt)} — <span className="font-sans font-medium">{a.doctorName}</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="op-badge-slate !text-[10px]">{a.queueStatus}</span>
                          <Link to={`/doctor?appointmentId=${a.id}`} className="text-[11px] font-semibold text-[#0f5c52] hover:underline">
                            Open Chart
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Encounters */}
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#58635f]">Signed &amp; Draft Encounters ({chart.encounters.length})</h3>
                <div className="mt-1.5 space-y-2">
                  {chart.encounters.length === 0 ? (
                    <p className="text-xs text-[#6e7975]">No encounters recorded yet.</p>
                  ) : (
                    chart.encounters.map((enc) => (
                      <div key={enc.id} className="rounded-md border border-[#e5dfd3] p-2.5 text-xs">
                        <div className="flex justify-between gap-2 font-semibold">
                          <span>{enc.diagnosis || 'No diagnosis'} — {enc.doctorName}</span>
                          <span className={enc.status === 'SIGNED' ? 'op-badge-emerald !text-[10px]' : 'op-badge-amber !text-[10px]'}>{enc.status}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#58635f]">{formatIstDateTime(enc.createdAt)} • {enc.items.length} Rx item(s) • {enc.addenda.length} addendum(a)</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Invoices */}
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#58635f]">Billing Receipts ({chart.invoices.length})</h3>
                <div className="mt-1.5 space-y-1.5">
                  {chart.invoices.length === 0 ? (
                    <p className="text-xs text-[#6e7975]">No receipts issued yet.</p>
                  ) : (
                    chart.invoices.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between rounded-md border border-[#e5dfd3] px-3 py-2 text-xs tabular-nums">
                        <span><strong>{inv.receiptNumber}</strong> • {formatIstDateTime(inv.createdAt)}</span>
                        <span className="font-bold">{formatInr(inv.totalInr)} ({inv.voidedAt ? 'VOIDED' : inv.status})</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Patient Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowCreate(false); }}
        >
          <form onSubmit={handleCreate} className="op-card w-full max-w-md space-y-3 p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e5dfd3] pb-2">
              <h2 className="text-sm font-bold text-[#17201e]">
                {isUnknown ? 'Emergency Unknown Patient (UNK)' : 'Register New Patient'}
              </h2>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            {duplicates.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-[#ecc88e] bg-[#fdf4e3] p-2.5 text-xs text-[#92400e]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <strong>Possible match / shared family phone:</strong>{' '}
                  {duplicates.map((d) => `${d.fullName} (${d.uhid})`).join(', ')}. You may still register a new family member.
                </div>
              </div>
            )}

            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={isUnknown ? 'e.g., Unknown Male (ER)' : 'Full Name'} className="op-input" />
            {!isUnknown && (
              <input type="text" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210 (non-unique for family)" className="op-input" />
            )}
            <div className="grid grid-cols-2 gap-2">
              <input type="number" required min={0} max={130} value={approxAge} onChange={(e) => setApproxAge(e.target.value)} placeholder="Approx Age (yrs)" className="op-input tabular-nums" />
              <select value={sex} onChange={(e) => setSex(e.target.value as Sex)} className="op-input">
                {SEX_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={allergyState} onChange={(e) => setAllergyState(e.target.value as AllergyState)} className="op-input">
                {ALLERGY_STATES.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <input
                type="text"
                disabled={allergyState !== 'ALLERGIC'}
                value={allergiesText}
                onChange={(e) => setAllergiesText(e.target.value)}
                placeholder="e.g., Penicillin, Sulfa"
                className="op-input"
              />
            </div>

            {!isUnknown && (
              <label className="flex items-start gap-2 rounded-md border border-[#ded9ce] bg-[#faf8f4] p-2.5 text-[11px] leading-snug text-[#24302c] cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={consentRecorded}
                  onChange={(e) => setConsentRecorded(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#0f5c52]"
                />
                <span>
                  <strong>DPDP Act 2023 Consent:</strong> Patient/guardian informed that demographics &amp; clinical records are stored solely for hospital OPD care and billing.
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2 border-t border-[#e5dfd3] pt-3">
              <button type="button" onClick={() => setShowCreate(false)} className="op-btn-secondary">Cancel</button>
              <button type="submit" className={isUnknown ? 'op-btn-danger' : 'op-btn-primary'}>
                {isUnknown ? 'Create UNK Record' : 'Register Patient'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
