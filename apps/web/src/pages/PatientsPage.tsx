import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Plus, Siren, X } from 'lucide-react';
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
  const [duplicates, setDuplicates] = useState<PatientDto[]>([]);

  // Edit Modal
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAllergyState, setEditAllergyState] = useState<AllergyState>('UNVERIFIED');
  const [editAllergies, setEditAllergies] = useState('');
  const [editReason, setEditReason] = useState('');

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
  }, [params, openChart]);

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
        consentRecorded: true,
      });
      setShowCreate(false);
      setFullName('');
      setPhone('');
      setApproxAge('');
      setAllergiesText('');
      setAllergyState('UNVERIFIED');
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
          <h1 className="text-lg font-bold text-slate-900">Patient Registry</h1>
          <p className="text-xs text-slate-500">UHID primary key • Family members can share one +91 phone</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setIsUnknown(true);
              setSex('UNKNOWN');
              setShowCreate(true);
            }}
            className="op-btn-danger"
          >
            <Siren className="h-3.5 w-3.5" />
            Unknown Emergency
          </button>
          <button
            type="button"
            onClick={() => {
              setIsUnknown(false);
              setSex('MALE');
              setShowCreate(true);
            }}
            className="op-btn-primary"
          >
            <Plus className="h-3.5 w-3.5" />
            Register Patient
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded border px-3 py-2 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* List */}
        <div className="op-card lg:col-span-5 flex flex-col">
          <div className="border-b border-slate-200 p-2.5">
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
          <div className="max-h-[68vh] divide-y divide-slate-100 overflow-y-auto">
            {loading ? (
              <p className="p-6 text-center text-xs text-slate-500">Searching…</p>
            ) : patients.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No patients found.</p>
            ) : (
              patients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void openChart(p.id)}
                  className={`flex w-full items-start justify-between px-3 py-2.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                    chart?.patient.id === p.id ? 'bg-teal-50' : ''
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">{p.fullName}</p>
                    <p className="tabular-nums text-[11px] text-slate-500">
                      {p.uhid} • {p.phone ?? 'No phone'} • {p.approxAgeYears ?? '—'}y/{p.sex[0]}
                    </p>
                  </div>
                  {p.allergyState === 'ALLERGIC' && (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">ALLERGY</span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chart */}
        <div className="op-card lg:col-span-7 p-4">
          {!chart ? (
            <p className="py-16 text-center text-xs text-slate-500">Select a patient to view chart, allergies, vitals, signed encounters & receipts.</p>
          ) : (
            <div className="space-y-4">
              {/* Sticky 3-ID Banner */}
              <div className="rounded border border-slate-300 bg-slate-50 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{chart.patient.fullName}</h2>
                    <p className="text-xs tabular-nums text-slate-600">
                      UHID: <strong>{chart.patient.uhid}</strong> • {chart.patient.approxAgeYears ?? '—'}y/{chart.patient.sex} • Phone: {chart.patient.phone ?? 'None'}
                    </p>
                  </div>
                  <button type="button" onClick={() => setEditing((v) => !v)} className="op-btn-secondary !py-1 !text-[11px]">
                    {editing ? 'Cancel Edit' : 'Edit Demographics'}
                  </button>
                </div>

                {/* Allergy Strip */}
                <div
                  className={`mt-2 rounded border px-2.5 py-1.5 text-xs font-bold ${
                    chart.patient.allergyState === 'ALLERGIC'
                      ? 'border-rose-400 bg-rose-100 text-rose-900'
                      : chart.patient.allergyState === 'NKDA'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-amber-300 bg-amber-50 text-amber-900'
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
                <form onSubmit={handleEditSave} className="space-y-2.5 rounded border border-slate-200 bg-white p-3">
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

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Signed & Draft Encounters ({chart.encounters.length})</h3>
                <div className="mt-1.5 space-y-2">
                  {chart.encounters.length === 0 ? (
                    <p className="text-xs text-slate-400">No encounters recorded yet.</p>
                  ) : (
                    chart.encounters.map((enc) => (
                      <div key={enc.id} className="rounded border border-slate-200 p-2.5 text-xs">
                        <div className="flex justify-between font-semibold">
                          <span>{enc.diagnosis || 'No diagnosis'} — {enc.doctorName}</span>
                          <span className={enc.status === 'SIGNED' ? 'text-emerald-700' : 'text-amber-700'}>{enc.status}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">{formatIstDateTime(enc.createdAt)} • {enc.items.length} Rx item(s) • {enc.addenda.length} addendum(a)</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Billing Receipts ({chart.invoices.length})</h3>
                <div className="mt-1.5 space-y-1.5">
                  {chart.invoices.length === 0 ? (
                    <p className="text-xs text-slate-400">No receipts issued yet.</p>
                  ) : (
                    chart.invoices.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between rounded border border-slate-200 px-2.5 py-2 text-xs tabular-nums">
                        <span><strong>{inv.receiptNumber}</strong> • {formatIstDateTime(inv.createdAt)}</span>
                        <span className="font-bold">{formatInr(inv.totalInr)} ({inv.status})</span>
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreate} className="op-card w-full max-w-md space-y-3 p-5 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                {isUnknown ? 'Emergency Unknown Patient (UNK)' : 'Register New Patient'}
              </h2>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            {duplicates.length > 0 && (
              <div className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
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
              <input type="number" required min={0} max={130} value={approxAge} onChange={(e) => setApproxAge(e.target.value)} placeholder="Approx Age (yrs)" className="op-input" />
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

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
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
