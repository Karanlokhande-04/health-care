import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, FilePlus2, Lock, Plus, Printer, Save, Trash2 } from 'lucide-react';
import {
  formatIstDateTime,
  type AppointmentDto,
  type EncounterDto,
  type FavoriteMedicine,
  type HospitalSettingsDto,
  type PrescriptionItem,
  type StaffDto,
  type VitalsDto,
} from '@vitalcare/shared';
import { ApiError, opdApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

function todayIstIso(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function DoctorPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [queue, setQueue] = useState<AppointmentDto[]>([]);
  const [doctorProfile, setDoctorProfile] = useState<StaffDto | null>(null);
  const [settings, setSettings] = useState<HospitalSettingsDto | null>(null);
  const [activeApt, setActiveApt] = useState<AppointmentDto | null>(null);
  const [vitalsList, setVitalsList] = useState<VitalsDto[]>([]);
  const [encounter, setEncounter] = useState<EncounterDto | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [printMode, setPrintMode] = useState<'print-a4' | 'print-a5'>('print-a4');

  // Encounter Form
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUpDays, setFollowUpDays] = useState('7');
  const [items, setItems] = useState<Array<PrescriptionItem & { _key: string }>>([]);
  const [busy, setBusy] = useState(false);

  const nextRowKey = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Vitals Entry
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [pulse, setPulse] = useState('');
  const [spo2, setSpo2] = useState('');
  const [tempF, setTempF] = useState('');
  const [weightKg, setWeightKg] = useState('');

  // Addendum
  const [addReason, setAddReason] = useState('');
  const [addContent, setAddContent] = useState('');
  const [showAddendum, setShowAddendum] = useState(false);

  const loadQueue = useCallback(async () => {
    try {
      const [apts, docs, s] = await Promise.all([
        opdApi.appointments.list({ date: todayIstIso() }),
        opdApi.staff.doctors(),
        opdApi.settings.get(),
      ]);
      setQueue(apts);
      setSettings(s);
      const mine = docs.find((d) => d.id === user?.id) ?? docs[0] ?? null;
      setDoctorProfile(mine);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load OPD queue' });
    }
  }, [user?.id]);

  const openAppointment = useCallback(async (id: string) => {
    try {
      const detail = await opdApi.appointments.detail(id);
      setActiveApt(detail.appointment);
      setVitalsList(detail.vitals);
      setEncounter(detail.encounter);
      setChiefComplaint(detail.encounter?.chiefComplaint ?? '');
      setClinicalNotes(detail.encounter?.clinicalNotes ?? '');
      setDiagnosis(detail.encounter?.diagnosis ?? '');
      setAdvice(detail.encounter?.advice ?? '');
      setFollowUpDays(detail.encounter?.followUpDays !== null && detail.encounter?.followUpDays !== undefined ? String(detail.encounter.followUpDays) : '7');
      setItems((detail.encounter?.items ?? []).map((it) => ({ ...it, _key: nextRowKey() })));
      setShowAddendum(false);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to open chart' });
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    const id = params.get('appointmentId');
    if (id) void openAppointment(id);
  }, [params, openAppointment]);

  const isLocked = encounter?.status === 'SIGNED';

  const handleRecordVitals = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeApt || busy) return;
    if (!systolic && !diastolic && !pulse && !spo2 && !tempF && !weightKg) {
      setFeedback({ type: 'err', text: 'Enter at least one vital measurement before logging.' });
      return;
    }
    setBusy(true);
    try {
      const v = await opdApi.vitals.record({
        appointmentId: activeApt.id,
        ...(systolic ? { systolic: Number(systolic) } : {}),
        ...(diastolic ? { diastolic: Number(diastolic) } : {}),
        ...(pulse ? { pulse: Number(pulse) } : {}),
        ...(spo2 ? { spo2: Number(spo2) } : {}),
        ...(tempF ? { tempF: Number(tempF) } : {}),
        ...(weightKg ? { weightKg: Number(weightKg) } : {}),
      });
      setSystolic('');
      setDiastolic('');
      setPulse('');
      setSpo2('');
      setTempF('');
      setWeightKg('');
      setFeedback({
        type: v.isCritical ? 'err' : 'ok',
        text: v.isCritical ? `CRITICAL VITALS ALERT: ${v.criticalFlags.join(' • ')}` : 'Vitals recorded.',
      });
      await openAppointment(activeApt.id);
      await loadQueue();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Vitals failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async (): Promise<EncounterDto | null> => {
    if (!activeApt || busy) return null;
    setBusy(true);
    try {
      const cleanItems: PrescriptionItem[] = items.map(({ _key: _omit, ...rest }) => rest);
      const saved = await opdApi.encounters.saveDraft(activeApt.id, {
        chiefComplaint: chiefComplaint.trim() || undefined,
        clinicalNotes: clinicalNotes.trim() || undefined,
        diagnosis: diagnosis.trim() || undefined,
        advice: advice.trim() || undefined,
        followUpDays: followUpDays ? Number(followUpDays) : null,
        items: cleanItems,
      });
      setEncounter(saved);
      setFeedback({ type: 'ok', text: 'Draft saved.' });
      return saved;
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Save failed' });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSignAndLock = async () => {
    if (!activeApt) return;
    const saved = await handleSaveDraft();
    if (!saved) return;
    try {
      const signed = await opdApi.encounters.sign(saved.id);
      setEncounter(signed);
      setFeedback({ type: 'ok', text: 'Encounter SIGNED & LOCKED. Corrections now require a versioned addendum.' });
      await loadQueue();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Sign failed' });
    }
  };

  const handleAddAddendum = async (e: FormEvent) => {
    e.preventDefault();
    if (!encounter) return;
    try {
      const updated = await opdApi.encounters.addAddendum(encounter.id, {
        reason: addReason.trim(),
        content: addContent.trim(),
      });
      setEncounter(updated);
      setAddReason('');
      setAddContent('');
      setShowAddendum(false);
      setFeedback({ type: 'ok', text: 'Versioned addendum appended.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Addendum failed' });
    }
  };

  const addQuickMedicine = (med: FavoriteMedicine) => {
    if (isLocked) return;
    setItems((prev) => [...prev, { ...med, _key: nextRowKey() }]);
  };

  const favMeds = doctorProfile?.doctorProfile?.favoriteMedicines ?? [];
  const templates = doctorProfile?.doctorProfile?.noteTemplates ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left Queue Panel */}
      <div className="no-print op-card lg:col-span-3 flex flex-col max-h-[82vh]">
        <div className="border-b border-slate-200 px-3 py-2.5">
          <h1 className="text-sm font-bold text-slate-900">Doctor OPD Queue</h1>
          <p className="text-[11px] text-slate-500">Critical vitals & priority float to top</p>
        </div>
        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {queue.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">No patients queued today.</p>
          ) : (
            queue.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setParams({ appointmentId: q.id });
                  void openAppointment(q.id);
                }}
                className={`w-full px-3 py-2.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                  activeApt?.id === q.id ? 'bg-teal-50 border-l-2 border-teal-700' : ''
                } ${q.hasCriticalVitals ? 'bg-rose-50/70' : ''}`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="tabular-nums">#{q.tokenNumber} {q.patientName}</span>
                  {q.hasCriticalVitals && <AlertTriangle className="h-3.5 w-3.5 text-rose-700" />}
                </div>
                <p className="text-[11px] text-slate-500">
                  {q.patientUhid} • {q.patientAgeLabel}/{q.patientSex[0]} • {q.queueStatus}
                </p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right Encounter Console */}
      <div className="lg:col-span-9 space-y-3">
        {feedback && (
          <div className={`no-print rounded border px-3 py-2 text-xs font-medium ${feedback.type === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-rose-300 bg-rose-50 text-rose-900'}`}>
            {feedback.text}
          </div>
        )}

        {!activeApt ? (
          <div className="op-card p-12 text-center text-xs text-slate-500">
            Select a patient from the queue on the left to record vitals, write prescription, and sign.
          </div>
        ) : (
          <div className={`op-card p-4 sm:p-5 space-y-4 ${printMode}`}>
            {/* Print-Only Hospital Header (NMC Reg. No. mandatory in India) */}
            <div className="hidden print:block border-b-2 border-slate-900 pb-2 mb-3">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{settings?.name ?? 'VitalCare Hospital'}</h2>
                  <p className="text-xs text-slate-700">{settings?.address ?? ''}</p>
                  <p className="text-xs text-slate-700">Phone: {settings?.phone ?? '—'} • ER: {settings?.erHotline ?? '108'}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold">{encounter?.doctorName ?? activeApt.doctorName}</p>
                  <p>{encounter?.doctorQualification ?? ''}</p>
                  <p className="font-semibold">Reg. No: {encounter?.doctorNmcReg ?? activeApt.doctorNmcReg ?? '—'}</p>
                </div>
              </div>
            </div>

            {/* Sticky 3-ID Banner + Red Allergy Strip */}
            <div className="rounded border border-slate-300 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {activeApt.patientName} <span className="font-normal text-slate-600">({activeApt.patientAgeLabel}/{activeApt.patientSex})</span>
                  </p>
                  <p className="text-xs tabular-nums text-slate-600">
                    UHID: <strong>{activeApt.patientUhid}</strong> • Token #{activeApt.tokenNumber} • {formatIstDateTime(activeApt.scheduledAt)}
                  </p>
                </div>
                <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${isLocked ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-amber-300 bg-amber-50 text-amber-800'}`}>
                  {isLocked ? 'SIGNED & LOCKED' : 'DRAFT'}
                </span>
              </div>
              <div
                className={`mt-2 rounded border px-2.5 py-1 text-xs font-bold ${
                  activeApt.patientAllergyState === 'ALLERGIC'
                    ? 'border-rose-400 bg-rose-100 text-rose-900'
                    : activeApt.patientAllergyState === 'NKDA'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                ALLERGIES: {activeApt.patientAllergyState === 'ALLERGIC' ? activeApt.patientAllergies.join(', ') : activeApt.patientAllergyState}
              </div>
            </div>

            {/* Quick Vitals Bar */}
            <div className="no-print rounded border border-slate-200 p-3">
              <form onSubmit={handleRecordVitals} className="grid grid-cols-3 gap-2 sm:grid-cols-7">
                <input type="number" placeholder="Sys BP" value={systolic} onChange={(e) => setSystolic(e.target.value)} className="op-input tabular-nums" />
                <input type="number" placeholder="Dia BP" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} className="op-input tabular-nums" />
                <input type="number" placeholder="Pulse" value={pulse} onChange={(e) => setPulse(e.target.value)} className="op-input tabular-nums" />
                <input type="number" placeholder="SpO2 %" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="op-input tabular-nums" />
                <input type="number" step="0.1" placeholder="Temp °F" value={tempF} onChange={(e) => setTempF(e.target.value)} className="op-input tabular-nums" />
                <input type="number" step="0.1" placeholder="Wt kg" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="op-input tabular-nums" />
                <button type="submit" disabled={busy} className="op-btn-secondary">{busy ? 'Saving…' : 'Log Vitals'}</button>
              </form>
              {vitalsList[0] && (
                <div className={`mt-2 text-xs tabular-nums ${vitalsList[0].isCritical ? 'font-bold text-rose-800' : 'text-slate-600'}`}>
                  Latest: BP {vitalsList[0].systolic ?? '—'}/{vitalsList[0].diastolic ?? '—'} • Pulse {vitalsList[0].pulse ?? '—'} • SpO2 {vitalsList[0].spo2 ?? '—'}% • Temp {vitalsList[0].tempF ?? '—'}°F • Wt {vitalsList[0].weightKg ?? '—'}kg
                  {vitalsList[0].isCritical && `  [CRITICAL: ${vitalsList[0].criticalFlags.join(', ')}]`}
                </div>
              )}
            </div>

            {/* Templates (no-print) */}
            {!isLocked && templates.length > 0 && (
              <div className="no-print flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Templates:</span>
                {templates.map((t) => (
                  <button
                    key={t.title}
                    type="button"
                    onClick={() => {
                      setChiefComplaint(t.chiefComplaint ?? '');
                      setClinicalNotes(t.clinicalNotes ?? '');
                      setDiagnosis(t.diagnosis ?? '');
                      setAdvice(t.advice ?? '');
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium hover:border-teal-600 hover:text-teal-800 cursor-pointer"
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            )}

            {/* Clinical Notes */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">Chief Complaint</label>
                <input type="text" disabled={isLocked} value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} className="op-input" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">Diagnosis</label>
                <input type="text" disabled={isLocked} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="op-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">Clinical Notes</label>
                <textarea rows={2} disabled={isLocked} value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} className="op-input" />
              </div>
            </div>

            {/* Prescription Builder */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Rx — Prescription</h3>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          _key: nextRowKey(),
                          medicineName: '',
                          dosage: '',
                          timingMorning: true,
                          timingAfternoon: false,
                          timingNight: true,
                          foodTiming: 'AFTER_FOOD',
                          durationDays: 5,
                        },
                      ])
                    }
                    className="no-print op-btn-secondary !py-1 !text-[11px]"
                  >
                    <Plus className="h-3 w-3" /> Add Medicine Row
                  </button>
                )}
              </div>

              {!isLocked && favMeds.length > 0 && (
                <div className="no-print mb-2 flex flex-wrap gap-1.5">
                  {favMeds.map((m) => (
                    <button
                      key={m.medicineName}
                      type="button"
                      onClick={() => addQuickMedicine(m)}
                      className="rounded border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 hover:bg-teal-100 cursor-pointer"
                    >
                      + {m.medicineName}
                    </button>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto rounded border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5">Medicine</th>
                      <th className="px-2 py-1.5">Dose</th>
                      <th className="px-2 py-1.5">M - A - N</th>
                      <th className="px-2 py-1.5">Food</th>
                      <th className="px-2 py-1.5">Days</th>
                      {!isLocked && <th className="no-print px-2 py-1.5" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.length === 0 ? (
                      <tr><td colSpan={6} className="px-2 py-3 text-center text-slate-400">No medicines added.</td></tr>
                    ) : (
                      items.map((it, idx) => (
                        <tr key={it._key}>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={it.medicineName}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, medicineName: e.target.value } : x)))}
                              className="op-input !py-1"
                            />
                          </td>
                          <td className="px-2 py-1.5 w-24">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={it.dosage}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x)))}
                              className="op-input !py-1"
                            />
                          </td>
                          <td className="px-2 py-1.5 whitespace-nowrap tabular-nums font-semibold">
                            <span className="hidden print:inline">
                              {`${it.timingMorning ? '1' : '0'}-${it.timingAfternoon ? '1' : '0'}-${it.timingNight ? '1' : '0'}`}
                            </span>
                            <div className="print:hidden flex gap-1.5">
                              {(['timingMorning', 'timingAfternoon', 'timingNight'] as const).map((k, ki) => (
                                <label key={k} className="inline-flex items-center gap-0.5 text-[10px]">
                                  <input
                                    type="checkbox"
                                    disabled={isLocked}
                                    checked={it[k]}
                                    onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, [k]: e.target.checked } : x)))}
                                  />
                                  {['M', 'A', 'N'][ki]}
                                </label>
                              ))}
                            </div>
                          </td>
                          <td className="px-2 py-1.5">
                            <select
                              disabled={isLocked}
                              value={it.foodTiming}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, foodTiming: e.target.value as PrescriptionItem['foodTiming'] } : x)))}
                              className="op-input !py-1 !text-[11px]"
                            >
                              <option value="AFTER_FOOD">After Food</option>
                              <option value="BEFORE_FOOD">Before Food</option>
                              <option value="ANYTIME">Anytime</option>
                            </select>
                          </td>
                          <td className="px-2 py-1.5 w-16">
                            <input
                              type="number"
                              min={1}
                              max={365}
                              disabled={isLocked}
                              value={it.durationDays}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, durationDays: Number(e.target.value) } : x)))}
                              className="op-input !py-1 tabular-nums"
                            />
                          </td>
                          {!isLocked && (
                            <td className="no-print px-2 py-1.5">
                              <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="text-rose-600 cursor-pointer">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">Advice / Precautions</label>
                <textarea rows={2} disabled={isLocked} value={advice} onChange={(e) => setAdvice(e.target.value)} className="op-input" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">Follow-Up (days)</label>
                <input type="number" min={0} disabled={isLocked} value={followUpDays} onChange={(e) => setFollowUpDays(e.target.value)} className="op-input tabular-nums" />
              </div>
            </div>

            {/* Versioned Addenda */}
            {encounter && encounter.addenda.length > 0 && (
              <div className="rounded border border-amber-300 bg-amber-50 p-3 text-xs space-y-1.5">
                <p className="font-bold text-amber-900">Revised — Versioned Addenda ({encounter.addenda.length})</p>
                {encounter.addenda.map((a) => (
                  <div key={a.id} className="border-t border-amber-200 pt-1">
                    <p className="font-semibold">{a.reason} — {a.authorName} ({formatIstDateTime(a.createdAt)})</p>
                    <p>{a.content}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Print Signature Line */}
            <div className="hidden print:flex justify-end pt-10 text-xs">
              <div className="text-center border-t border-slate-700 pt-1 w-48">
                <p className="font-bold">{encounter?.doctorName ?? activeApt.doctorName}</p>
                <p>Reg. No: {encounter?.doctorNmcReg ?? activeApt.doctorNmcReg ?? '—'}</p>
              </div>
            </div>

            {/* Action Bar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <div className="flex items-center gap-2">
                <select value={printMode} onChange={(e) => setPrintMode(e.target.value as 'print-a4' | 'print-a5')} className="op-input !w-auto !py-1 !text-xs">
                  <option value="print-a4">Print Size: A4</option>
                  <option value="print-a5">Print Size: A5</option>
                </select>
                <button type="button" onClick={() => window.print()} className="op-btn-secondary">
                  <Printer className="h-3.5 w-3.5" /> Print Rx
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {!isLocked ? (
                  <>
                    <button type="button" onClick={() => void handleSaveDraft()} className="op-btn-secondary">
                      <Save className="h-3.5 w-3.5" /> Save Draft
                    </button>
                    <button type="button" onClick={() => void handleSignAndLock()} className="op-btn-primary">
                      <Lock className="h-3.5 w-3.5" /> Sign & Lock Rx
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setShowAddendum((v) => !v)} className="op-btn-secondary">
                    <FilePlus2 className="h-3.5 w-3.5" /> Add Revised Addendum
                  </button>
                )}
              </div>
            </div>

            {showAddendum && isLocked && (
              <form onSubmit={handleAddAddendum} className="no-print space-y-2 rounded border border-amber-300 bg-amber-50 p-3">
                <p className="text-xs font-bold text-amber-900">Original signed Rx stays immutable — this appends a timestamped revision.</p>
                <input type="text" required minLength={5} value={addReason} onChange={(e) => setAddReason(e.target.value)} placeholder="Reason for revision" className="op-input" />
                <textarea rows={2} required minLength={3} value={addContent} onChange={(e) => setAddContent(e.target.value)} placeholder="Addendum note / corrected dose" className="op-input" />
                <button type="submit" className="op-btn-primary">Append Addendum</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
