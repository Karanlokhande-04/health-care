import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  FilePlus2,
  Lock,
  Plus,
  Printer,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  evaluateCriticalVitals,
  formatIstDateTime,
  type AppointmentDto,
  type EncounterDto,
  type FavoriteMedicine,
  type HospitalSettingsDto,
  type NoteTemplate,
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

  // Quick-Rx & Template Studio Drawer
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefMedName, setPrefMedName] = useState('');
  const [prefMedDose, setPrefMedDose] = useState('');
  const [prefMedDays, setPrefMedDays] = useState('5');
  const [prefTplTitle, setPrefTplTitle] = useState('');
  const [prefTplDiag, setPrefTplDiag] = useState('');
  const [prefTplAdvice, setPrefTplAdvice] = useState('');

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

  // Live pre-save critical vitals preview (reuses exact backend rule!)
  const liveVitalWarnings = useMemo(() => {
    if (!systolic && !diastolic && !pulse && !spo2 && !tempF) return [];
    return evaluateCriticalVitals({
      ...(systolic ? { systolic: Number(systolic) } : {}),
      ...(diastolic ? { diastolic: Number(diastolic) } : {}),
      ...(pulse ? { pulse: Number(pulse) } : {}),
      ...(spo2 ? { spo2: Number(spo2) } : {}),
      ...(tempF ? { tempF: Number(tempF) } : {}),
    });
  }, [systolic, diastolic, pulse, spo2, tempF]);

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
      setFollowUpDays(
        detail.encounter?.followUpDays !== null && detail.encounter?.followUpDays !== undefined
          ? String(detail.encounter.followUpDays)
          : '7',
      );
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
  const nextWaiting = useMemo(
    () => queue.find((q) => q.id !== activeApt?.id && (q.queueStatus === 'WAITING' || q.queueStatus === 'CALLED')) ?? null,
    [queue, activeApt?.id],
  );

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
    const nonBlankItems = items.filter((r) => r.medicineName.trim() !== '' || r.dosage.trim() !== '');
    const incompleteRow = nonBlankItems.findIndex((r) => !r.medicineName.trim() || !r.dosage.trim());
    if (incompleteRow !== -1) {
      setFeedback({
        type: 'err',
        text: `Medicine row #${incompleteRow + 1} requires both Medicine Name and Dose (or delete the row).`,
      });
      return null;
    }
    setBusy(true);
    try {
      const cleanItems: PrescriptionItem[] = nonBlankItems.map(({ _key: _omit, ...rest }) => ({
        ...rest,
        medicineName: rest.medicineName.trim(),
        dosage: rest.dosage.trim(),
      }));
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
      const detailText =
        err instanceof ApiError && err.fieldErrors
          ? ` (${Object.entries(err.fieldErrors).map(([k, v]) => `${k}: ${v.join(', ')}`).join('; ')})`
          : '';
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? `[${err.code}] ${err.message}${detailText}` : 'Save failed',
      });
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

  const savePrefs = async (nextMeds: FavoriteMedicine[], nextTemplates: NoteTemplate[]) => {
    try {
      const updated = await opdApi.staff.updateDoctorPrefs({
        favoriteMedicines: nextMeds,
        noteTemplates: nextTemplates,
      });
      setDoctorProfile(updated);
      setFeedback({ type: 'ok', text: 'Quick-Rx chips & templates saved to your profile.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to save preferences' });
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left Queue Panel */}
      <div className="no-print op-card lg:col-span-3 flex flex-col max-h-[82vh]">
        <div className="flex items-center justify-between border-b border-[#e5dfd3] px-3 py-2.5">
          <div>
            <h1 className="text-sm font-bold text-[#17201e]">Doctor OPD Queue</h1>
            <p className="text-[11px] text-[#58635f]">Critical vitals &amp; priority float to top</p>
          </div>
          <button
            type="button"
            onClick={() => setShowPrefs(true)}
            className="op-btn-secondary !p-1.5"
            title="Manage Quick-Rx chips & templates"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex-1 divide-y divide-[#eee9de] overflow-y-auto">
          {queue.length === 0 ? (
            <p className="p-4 text-xs text-[#58635f]">No patients queued today.</p>
          ) : (
            queue.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setParams({ appointmentId: q.id });
                  void openAppointment(q.id);
                }}
                className={`w-full px-3 py-2.5 text-left text-xs hover:bg-[#faf8f4] cursor-pointer ${
                  activeApt?.id === q.id ? 'bg-[#eaf3f0] border-l-2 border-[#0f5c52]' : ''
                } ${q.hasCriticalVitals ? 'bg-[#fef0ee]' : ''}`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="tabular-nums">#{q.tokenNumber} {q.patientName}</span>
                  {q.hasCriticalVitals && <AlertTriangle className="h-3.5 w-3.5 text-[#b42318]" />}
                </div>
                <p className="text-[11px] text-[#58635f]">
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
          <div className={`no-print rounded-md border px-3 py-2 text-xs font-medium ${feedback.type === 'ok' ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440]' : 'border-[#f2b8b5] bg-[#fef0ee] text-[#912018]'}`}>
            {feedback.text}
          </div>
        )}

        {!activeApt ? (
          <div className="op-card p-12 text-center text-xs text-[#58635f]">
            Select a patient from the queue on the left to record vitals, write prescription, and sign.
          </div>
        ) : (
          <div className={`op-card p-4 sm:p-5 space-y-4 print:space-y-2.5 ${printMode}`}>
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
            <div className="rounded-md border border-[#d6d0c4] bg-[#faf8f4] p-3 print:bg-white print:border-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-[#17201e]">
                    {activeApt.patientName} <span className="font-normal text-[#58635f]">({activeApt.patientAgeLabel}/{activeApt.patientSex})</span>
                  </p>
                  <p className="text-xs tabular-nums text-[#58635f]">
                    UHID: <strong className="text-[#17201e]">{activeApt.patientUhid}</strong> • Token #{activeApt.tokenNumber} • {formatIstDateTime(activeApt.scheduledAt)}
                  </p>
                </div>
                <span className={`rounded border px-2 py-0.5 text-[11px] font-bold print:bg-white print:border-slate-900 print:text-slate-900 ${isLocked ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440]' : 'border-[#ecc88e] bg-[#fdf4e3] text-[#92400e]'}`}>
                  {isLocked ? 'SIGNED & LOCKED' : 'DRAFT'}
                </span>
              </div>
              <div
                className={`mt-2 rounded border px-2.5 py-1 text-xs font-bold print:bg-white print:text-slate-900 ${
                  activeApt.patientAllergyState === 'ALLERGIC'
                    ? 'border-[#d9534f] bg-[#fef0ee] text-[#912018] print:border-2 print:border-slate-900'
                    : activeApt.patientAllergyState === 'NKDA'
                      ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440] print:border-slate-700'
                      : 'border-[#ecc88e] bg-[#fdf4e3] text-[#92400e] print:border-slate-700'
                }`}
              >
                ALLERGIES: {activeApt.patientAllergyState === 'ALLERGIC' ? activeApt.patientAllergies.join(', ') : activeApt.patientAllergyState}
              </div>
            </div>

            {/* Quick Vitals Bar with Live Pre-Save Red Flag Preview */}
            <div className="no-print rounded-md border border-[#ded9ce] p-3">
              <form onSubmit={handleRecordVitals} className="grid grid-cols-3 gap-2 sm:grid-cols-7">
                <input type="number" placeholder="Sys BP" value={systolic} onChange={(e) => setSystolic(e.target.value)} className="op-input tabular-nums" />
                <input type="number" placeholder="Dia BP" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} className="op-input tabular-nums" />
                <input type="number" placeholder="Pulse" value={pulse} onChange={(e) => setPulse(e.target.value)} className="op-input tabular-nums" />
                <input type="number" placeholder="SpO2 %" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="op-input tabular-nums" />
                <input type="number" step="0.1" placeholder="Temp °F" value={tempF} onChange={(e) => setTempF(e.target.value)} className="op-input tabular-nums" />
                <input type="number" step="0.1" placeholder="Wt kg" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="op-input tabular-nums" />
                <button type="submit" disabled={busy} className="op-btn-secondary">{busy ? 'Saving…' : 'Log Vitals'}</button>
              </form>
              {liveVitalWarnings.length > 0 && (
                <div className="mt-2 flex items-center gap-1.5 rounded border border-[#f2b8b5] bg-[#fef0ee] px-2.5 py-1.5 text-[11px] font-bold text-[#912018]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Live triage preview: {liveVitalWarnings.join(' • ')}
                </div>
              )}
              {vitalsList[0] && (
                <div className={`mt-2 text-xs tabular-nums ${vitalsList[0].isCritical ? 'font-bold text-[#912018]' : 'text-[#58635f]'}`}>
                  Latest: BP {vitalsList[0].systolic ?? '—'}/{vitalsList[0].diastolic ?? '—'} • Pulse {vitalsList[0].pulse ?? '—'} • SpO2 {vitalsList[0].spo2 ?? '—'}% • Temp {vitalsList[0].tempF ?? '—'}°F • Wt {vitalsList[0].weightKg ?? '—'}kg
                  {vitalsList[0].isCritical && `  [CRITICAL: ${vitalsList[0].criticalFlags.join(', ')}]`}
                </div>
              )}
            </div>

            {/* Templates (no-print) */}
            {!isLocked && templates.length > 0 && (
              <div className="no-print flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#58635f]">Templates:</span>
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
                    className="rounded-md border border-[#cfc9bc] bg-white px-2 py-0.5 text-[11px] font-medium hover:border-[#0f5c52] hover:text-[#0f5c52] cursor-pointer"
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            )}

            {/* Clinical Notes */}
            <div className="grid gap-3 print:gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 print:mb-0.5 block text-[11px] font-semibold uppercase text-[#58635f] print:text-slate-800">Chief Complaint</label>
                <input type="text" disabled={isLocked} value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} className="op-input print:hidden" />
                <p className="hidden print:block text-xs text-slate-900">{chiefComplaint || '—'}</p>
              </div>
              <div>
                <label className="mb-1 print:mb-0.5 block text-[11px] font-semibold uppercase text-[#58635f] print:text-slate-800">Diagnosis</label>
                <input type="text" disabled={isLocked} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="op-input print:hidden" />
                <p className="hidden print:block text-xs font-semibold text-slate-900">{diagnosis || '—'}</p>
              </div>
              {(clinicalNotes.trim() || !isLocked) && (
                <div className={`sm:col-span-2 ${clinicalNotes.trim() ? '' : 'print:hidden'}`}>
                  <label className="mb-1 print:mb-0.5 block text-[11px] font-semibold uppercase text-[#58635f] print:text-slate-800">Clinical Notes</label>
                  <textarea rows={2} disabled={isLocked} value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} className="op-input print:hidden" />
                  <p className="hidden print:block text-xs whitespace-pre-wrap text-slate-900">{clinicalNotes}</p>
                </div>
              )}
            </div>

            {/* Prescription Builder */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#17201e]">Rx — Prescription</h3>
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
                      className="rounded-md border border-[#9cc7bd] bg-[#eaf3f0] px-2 py-0.5 text-[11px] font-medium text-[#0f5c52] hover:bg-[#d6e9e3] cursor-pointer"
                    >
                      + {m.medicineName}
                    </button>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto print:overflow-visible rounded-md border border-[#ded9ce] print:border-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#faf8f4] text-[10px] font-bold uppercase text-[#58635f]">
                    <tr>
                      <th className="px-2 py-1.5">Medicine</th>
                      <th className="px-2 py-1.5">Dose</th>
                      <th className="px-2 py-1.5">M - A - N</th>
                      <th className="px-2 py-1.5">Food</th>
                      <th className="px-2 py-1.5">Days</th>
                      {!isLocked && <th className="no-print px-2 py-1.5" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee9de]">
                    {items.length === 0 ? (
                      <tr><td colSpan={6} className="px-2 py-3 text-center text-[#6e7975]">No medicines added.</td></tr>
                    ) : (
                      items.map((it, idx) => (
                        <tr key={it._key}>
                          <td className="px-2 py-1.5 print:py-1">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={it.medicineName}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, medicineName: e.target.value } : x)))}
                              className="op-input !py-1 print:hidden"
                            />
                            <span className="hidden print:inline font-semibold text-slate-900">{it.medicineName}</span>
                          </td>
                          <td className="px-2 py-1.5 print:py-1 w-24 print:w-auto">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={it.dosage}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x)))}
                              className="op-input !py-1 print:hidden"
                            />
                            <span className="hidden print:inline text-slate-900 whitespace-nowrap">{it.dosage}</span>
                          </td>
                          <td className="px-2 py-1.5 print:py-1 whitespace-nowrap tabular-nums font-semibold">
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
                          <td className="px-2 py-1.5 print:py-1 whitespace-nowrap">
                            <select
                              disabled={isLocked}
                              value={it.foodTiming}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, foodTiming: e.target.value as PrescriptionItem['foodTiming'] } : x)))}
                              className="op-input !py-1 !text-[11px] print:hidden"
                            >
                              <option value="AFTER_FOOD">After Food</option>
                              <option value="BEFORE_FOOD">Before Food</option>
                              <option value="ANYTIME">Anytime</option>
                            </select>
                            <span className="hidden print:inline text-slate-900">
                              {it.foodTiming === 'AFTER_FOOD' ? 'After Food' : it.foodTiming === 'BEFORE_FOOD' ? 'Before Food' : 'Anytime'}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 print:py-1 w-16 print:w-auto whitespace-nowrap">
                            <input
                              type="number"
                              min={1}
                              max={365}
                              disabled={isLocked}
                              value={it.durationDays}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, durationDays: Number(e.target.value) } : x)))}
                              className="op-input !py-1 tabular-nums print:hidden"
                            />
                            <span className="hidden print:inline tabular-nums text-slate-900">{it.durationDays}d</span>
                          </td>
                          {!isLocked && (
                            <td className="no-print px-2 py-1.5">
                              <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="text-[#b42318] cursor-pointer">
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

            <div className="grid gap-3 print:gap-2 sm:grid-cols-4">
              <div className={`sm:col-span-3 ${advice.trim() ? '' : 'print:hidden'}`}>
                <label className="mb-1 print:mb-0.5 block text-[11px] font-semibold uppercase text-[#58635f] print:text-slate-800">Advice / Precautions</label>
                <textarea rows={2} disabled={isLocked} value={advice} onChange={(e) => setAdvice(e.target.value)} className="op-input print:hidden" />
                <p className="hidden print:block text-xs whitespace-pre-wrap text-slate-900">{advice}</p>
              </div>
              <div>
                <label className="mb-1 print:mb-0.5 block text-[11px] font-semibold uppercase text-[#58635f] print:text-slate-800">Follow-Up (days)</label>
                <input type="number" min={0} disabled={isLocked} value={followUpDays} onChange={(e) => setFollowUpDays(e.target.value)} className="op-input tabular-nums print:hidden" />
                <p className="hidden print:block text-xs font-semibold tabular-nums text-slate-900">{followUpDays ? `After ${followUpDays} day(s)` : '—'}</p>
              </div>
            </div>

            {/* Versioned Addenda */}
            {encounter && encounter.addenda.length > 0 && (
              <div className="rounded-md border border-[#ecc88e] bg-[#fdf4e3] p-3 text-xs space-y-1.5 print:bg-white print:border-slate-900 print-avoid-break">
                <p className="font-bold text-[#92400e] print:text-slate-900">Revised — Versioned Addenda ({encounter.addenda.length})</p>
                {encounter.addenda.map((a) => (
                  <div key={a.id} className="border-t border-[#ecc88e] pt-1">
                    <p className="font-semibold">{a.reason} — {a.authorName} ({formatIstDateTime(a.createdAt)})</p>
                    <p>{a.content}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Print Signature Line */}
            <div className="hidden print:flex justify-between items-end pt-8 print:pt-5 text-xs print-avoid-break">
              <div className="text-[10px] text-slate-700 space-y-0.5">
                <p>{settings?.name ?? 'VitalCare Hospital'}</p>
                <p>
                  {encounter?.signedAt
                    ? `Signed: ${formatIstDateTime(encounter.signedAt)}`
                    : 'DRAFT — NOT SIGNED'}
                </p>
                <p>Printed: {formatIstDateTime(new Date().toISOString())}</p>
              </div>
              <div className="text-center border-t border-slate-900 pt-1 w-56">
                <p className="font-bold">{encounter?.doctorName ?? activeApt.doctorName}</p>
                {encounter?.doctorQualification && <p>{encounter.doctorQualification}</p>}
                <p>Reg. No: {encounter?.doctorNmcReg ?? activeApt.doctorNmcReg ?? '—'}</p>
              </div>
            </div>

            {/* Action Bar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-[#e5dfd3] pt-3">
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
                      <Lock className="h-3.5 w-3.5" /> Sign &amp; Lock Rx
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => setShowAddendum((v) => !v)} className="op-btn-secondary">
                      <FilePlus2 className="h-3.5 w-3.5" /> Add Revised Addendum
                    </button>
                    {nextWaiting && (
                      <button
                        type="button"
                        onClick={() => {
                          setParams({ appointmentId: nextWaiting.id });
                          void openAppointment(nextWaiting.id);
                        }}
                        className="op-btn-primary"
                      >
                        Next Patient (#{nextWaiting.tokenNumber}) <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {showAddendum && isLocked && (
              <form onSubmit={handleAddAddendum} className="no-print space-y-2 rounded-md border border-[#ecc88e] bg-[#fdf4e3] p-3">
                <p className="text-xs font-bold text-[#92400e]">Original signed Rx stays immutable — this appends a timestamped revision.</p>
                <input type="text" required minLength={5} value={addReason} onChange={(e) => setAddReason(e.target.value)} placeholder="Reason for revision" className="op-input" />
                <textarea rows={2} required minLength={3} value={addContent} onChange={(e) => setAddContent(e.target.value)} placeholder="Addendum note / corrected dose" className="op-input" />
                <button type="submit" className="op-btn-primary">Append Addendum</button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Quick-Rx & Template Studio Drawer */}
      {showPrefs && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end bg-[#0a1a18]/50"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowPrefs(false); }}
        >
          <div className="h-full w-full max-w-md overflow-y-auto bg-[#fdfcf9] p-5 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-[#e5dfd3] pb-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#17201e]">Quick-Rx &amp; Template Studio</h2>
                <p className="text-[11px] text-[#58635f]">Persisted in PostgreSQL to your doctor account</p>
              </div>
              <button type="button" onClick={() => setShowPrefs(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#58635f]">Favorite Medicine Chips ({favMeds.length})</h3>
              <div className="space-y-1">
                {favMeds.map((m) => (
                  <div key={m.medicineName} className="flex items-center justify-between rounded border border-[#e5dfd3] px-2.5 py-1.5 text-xs">
                    <span><strong>{m.medicineName}</strong> • {m.dosage} ({m.durationDays}d)</span>
                    <button
                      type="button"
                      onClick={() => void savePrefs(favMeds.filter((x) => x.medicineName !== m.medicineName), templates)}
                      className="text-[#b42318]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <input type="text" placeholder="Medicine name" value={prefMedName} onChange={(e) => setPrefMedName(e.target.value)} className="op-input col-span-2 !text-xs" />
                <input type="text" placeholder="Dose" value={prefMedDose} onChange={(e) => setPrefMedDose(e.target.value)} className="op-input !text-xs" />
              </div>
              <div className="flex gap-1.5">
                <input type="number" min={1} max={365} placeholder="Days" value={prefMedDays} onChange={(e) => setPrefMedDays(e.target.value)} className="op-input !w-20 !text-xs tabular-nums" />
                <button
                  type="button"
                  onClick={() => {
                    if (!prefMedName.trim() || !prefMedDose.trim()) return;
                    const next: FavoriteMedicine = {
                      medicineName: prefMedName.trim(),
                      dosage: prefMedDose.trim(),
                      timingMorning: true,
                      timingAfternoon: false,
                      timingNight: true,
                      foodTiming: 'AFTER_FOOD',
                      durationDays: Number(prefMedDays || 5),
                    };
                    setPrefMedName('');
                    setPrefMedDose('');
                    void savePrefs([...favMeds, next], templates);
                  }}
                  className="op-btn-primary !py-1 !text-xs flex-1"
                >
                  Save Chip
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#e5dfd3] pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#58635f]">Clinical Note Templates ({templates.length})</h3>
              <div className="space-y-1">
                {templates.map((t) => (
                  <div key={t.title} className="flex items-center justify-between rounded border border-[#e5dfd3] px-2.5 py-1.5 text-xs">
                    <span><strong>{t.title}</strong> — {t.diagnosis || 'No diagnosis'}</span>
                    <button
                      type="button"
                      onClick={() => void savePrefs(favMeds, templates.filter((x) => x.title !== t.title))}
                      className="text-[#b42318]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <input type="text" placeholder="Template title (e.g. URI Follow-Up)" value={prefTplTitle} onChange={(e) => setPrefTplTitle(e.target.value)} className="op-input !text-xs" />
              <input type="text" placeholder="Default diagnosis" value={prefTplDiag} onChange={(e) => setPrefTplDiag(e.target.value)} className="op-input !text-xs" />
              <textarea rows={2} placeholder="Default advice / precautions" value={prefTplAdvice} onChange={(e) => setPrefTplAdvice(e.target.value)} className="op-input !text-xs" />
              <button
                type="button"
                onClick={() => {
                  if (!prefTplTitle.trim()) return;
                  const next: NoteTemplate = {
                    title: prefTplTitle.trim(),
                    diagnosis: prefTplDiag.trim() || undefined,
                    advice: prefTplAdvice.trim() || undefined,
                  };
                  setPrefTplTitle('');
                  setPrefTplDiag('');
                  setPrefTplAdvice('');
                  void savePrefs(favMeds, [...templates, next]);
                }}
                className="op-btn-primary !py-1 !text-xs w-full"
              >
                Save Template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
