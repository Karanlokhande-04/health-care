import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Printer, RefreshCw, X } from 'lucide-react';
import {
  formatInr,
  formatIstDateTime,
  type CashDrawerReportDto,
  type HospitalSettingsDto,
  type InvoiceDto,
  type PatientDto,
  type PaymentMethod,
} from '@vitalcare/shared';
import { ApiError, createIdempotencyKey, opdApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

function todayIstIso(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function BillingPage() {
  const { user } = useAuth();
  const [date, setDate] = useState(todayIstIso);
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [drawer, setDrawer] = useState<CashDrawerReportDto | null>(null);
  const [settings, setSettings] = useState<HospitalSettingsDto | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Receipt Modal
  const [showCreate, setShowCreate] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const [patientHits, setPatientHits] = useState<PatientDto[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientDto | null>(null);
  const [desc, setDesc] = useState('OPD Consultation');
  const [amount, setAmount] = useState('500');
  const [discount, setDiscount] = useState('0');
  const [discountReason, setDiscountReason] = useState('');
  const [cashAmt, setCashAmt] = useState('500');
  const [upiAmt, setUpiAmt] = useState('0');
  const [upiUtr, setUpiUtr] = useState('');
  const [cardAmt, setCardAmt] = useState('0');
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey('rcp'));

  // Void Modal
  const [voidTarget, setVoidTarget] = useState<InvoiceDto | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Print Target
  const [printTarget, setPrintTarget] = useState<InvoiceDto | null>(null);
  const [printTick, setPrintTick] = useState(0);
  const [showReport, setShowReport] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (printTick === 0) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => window.print());
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [printTick]);

  const loadData = useCallback(async () => {
    try {
      const [invs, rep, s] = await Promise.all([
        opdApi.invoices.list({ date }),
        opdApi.invoices.cashDrawer(date),
        opdApi.settings.get(),
      ]);
      setInvoices(invs);
      setDrawer(rep);
      setSettings(s);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load billing' });
    }
  }, [date]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!showCreate || patientSearch.trim().length < 2) {
      setPatientHits([]);
      return;
    }
    const timer = setTimeout(() => {
      void opdApi.patients.search(patientSearch.trim()).then(setPatientHits).catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [patientSearch, showCreate]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedPatient) {
      setFeedback({ type: 'err', text: 'Select a patient first.' });
      return;
    }
    setSubmitting(true);
    const payments: Array<{ method: PaymentMethod; amountInr: number; utrReference?: string }> = [];
    if (Number(cashAmt) > 0) payments.push({ method: 'CASH', amountInr: Number(cashAmt) });
    if (Number(upiAmt) > 0) payments.push({ method: 'UPI', amountInr: Number(upiAmt), utrReference: upiUtr.trim() });
    if (Number(cardAmt) > 0) payments.push({ method: 'CARD', amountInr: Number(cardAmt) });

    try {
      const inv = await opdApi.invoices.create(
        {
          patientId: selectedPatient.id,
          lineItems: [{ description: desc.trim() || 'OPD Consultation', amountInr: Number(amount) }],
          discountInr: Number(discount || 0),
          ...(Number(discount) > 0 ? { discountReason: discountReason.trim() } : {}),
          payments,
        },
        idemKey
      );
      setShowCreate(false);
      setSelectedPatient(null);
      setPatientSearch('');
      setDiscount('0');
      setDiscountReason('');
      setUpiAmt('0');
      setUpiUtr('');
      setCardAmt('0');
      setIdemKey(createIdempotencyKey('rcp'));
      setFeedback({ type: 'ok', text: `Receipt ${inv.receiptNumber} issued (${formatInr(inv.totalInr)} • ${inv.status}).` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Billing failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoid = async (e: FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    try {
      await opdApi.invoices.void(voidTarget.id, voidReason.trim());
      setVoidTarget(null);
      setVoidReason('');
      setFeedback({ type: 'ok', text: 'Receipt voided (audit logged; sequence number preserved).' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Void failed' });
    }
  };

  const handleReprint = async (inv: InvoiceDto) => {
    try {
      const updated = await opdApi.invoices.reprint(inv.id);
      setPrintTarget(updated);
      setPrintTick((t) => t + 1);
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Reprint failed' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Billing & Cash Counter</h1>
          <p className="text-xs text-slate-500">Split Cash/UPI/Card • Sequential receipts • Zero delete (Void with reason)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="op-input !w-auto" />
          <button type="button" onClick={() => setShowReport((v) => !v)} className="op-btn-secondary">
            {showReport ? 'Hide EOD Report' : 'EOD Cash Drawer'}
          </button>
          <button type="button" onClick={() => void loadData()} className="op-btn-secondary" aria-label="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIdemKey(createIdempotencyKey('rcp'));
              setShowCreate(true);
            }}
            className="op-btn-primary"
          >
            <Plus className="h-3.5 w-3.5" />
            New Receipt
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`no-print flex items-center justify-between rounded border px-3 py-2 text-xs font-medium ${feedback.type === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-rose-300 bg-rose-50 text-rose-900'}`}>
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Cash Drawer Summary */}
      {drawer && (
        <div className={`op-card p-4 ${showReport ? 'print:block' : 'no-print'}`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">End-of-Day Cash Drawer Summary ({drawer.date})</h2>
            <button type="button" onClick={() => { setPrintTarget(null); setShowReport(true); setPrintTick((t) => t + 1); }} className="no-print op-btn-secondary !py-1 !text-[11px]">
              <Printer className="h-3.5 w-3.5" /> Print Shift Report
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6 text-xs tabular-nums">
            <div className="rounded border border-slate-200 p-2.5"><p className="text-slate-500">Cash</p><p className="text-base font-bold">{formatInr(drawer.collectedCashInr)}</p></div>
            <div className="rounded border border-slate-200 p-2.5"><p className="text-slate-500">UPI</p><p className="text-base font-bold">{formatInr(drawer.collectedUpiInr)}</p></div>
            <div className="rounded border border-slate-200 p-2.5"><p className="text-slate-500">Card</p><p className="text-base font-bold">{formatInr(drawer.collectedCardInr)}</p></div>
            <div className="rounded border border-slate-200 p-2.5"><p className="text-slate-500">Discounts</p><p className="text-base font-bold text-amber-700">{formatInr(drawer.totalDiscountsInr)}</p></div>
            <div className="rounded border border-slate-200 p-2.5"><p className="text-slate-500">Pending Dues</p><p className="text-base font-bold text-rose-700">{formatInr(drawer.pendingDuesInr)}</p></div>
            <div className="rounded border border-teal-300 bg-teal-50 p-2.5"><p className="text-teal-800">Net Handover</p><p className="text-base font-bold text-teal-900">{formatInr(drawer.netHandoverInr)}</p></div>
          </div>
        </div>
      )}

      {/* Printable 80mm/A5 Receipt */}
      {printTarget && (
        <div className="hidden print:block print-80mm p-4 border border-slate-400 text-xs">
          <p className="text-center font-bold text-sm">{settings?.name ?? 'VitalCare Hospital'}</p>
          <p className="text-center text-[10px]">{settings?.address ?? ''}</p>
          <p className="text-center text-[10px]">Ph: {settings?.phone ?? '—'}</p>
          <hr className="my-2 border-slate-400" />
          {printTarget.reprintCount > 0 && (
            <p className="text-center font-bold border border-slate-800 py-0.5 mb-2">DUPLICATE COPY (#{printTarget.reprintCount})</p>
          )}
          <p><strong>Receipt:</strong> {printTarget.receiptNumber}</p>
          <p><strong>Date:</strong> {formatIstDateTime(printTarget.createdAt)}</p>
          <p><strong>Patient:</strong> {printTarget.patientName} ({printTarget.patientUhid})</p>
          <hr className="my-2 border-slate-400" />
          {printTarget.lineItems.map((i, idx) => (
            <div key={idx} className="flex justify-between">
              <span>{i.description}</span>
              <span>{formatInr(i.amountInr)}</span>
            </div>
          ))}
          {printTarget.discountInr > 0 && (
            <div className="flex justify-between"><span>Discount ({printTarget.discountReason})</span><span>-{formatInr(printTarget.discountInr)}</span></div>
          )}
          <hr className="my-2 border-slate-400" />
          <div className="flex justify-between font-bold"><span>TOTAL</span><span>{formatInr(printTarget.totalInr)}</span></div>
          {printTarget.payments.map((p) => (
            <div key={p.id} className="flex justify-between text-[10px]">
              <span>{p.method}{p.utrReference ? ` (${p.utrReference})` : ''}</span>
              <span>{formatInr(p.amountInr)}</span>
            </div>
          ))}
          <p className="mt-3 text-center text-[10px]">Status: {printTarget.status}{printTarget.voidReason ? ` (VOID: ${printTarget.voidReason})` : ''}</p>
        </div>
      )}

      {/* Invoices Table */}
      <div className="no-print op-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Receipt #</th>
              <th className="px-3 py-2">Patient</th>
              <th className="px-3 py-2">Items / Discount</th>
              <th className="px-3 py-2">Payments</th>
              <th className="px-3 py-2">Total / Due</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {invoices.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">No receipts on {date}.</td></tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className={inv.voidedAt ? 'bg-slate-50 text-slate-400' : ''}>
                  <td className="px-3 py-2.5 font-bold">{inv.receiptNumber}</td>
                  <td className="px-3 py-2.5">
                    <span className="font-semibold text-slate-900">{inv.patientName}</span>
                    <div className="text-[11px] text-slate-500">{inv.patientUhid}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    {inv.lineItems.map((i) => i.description).join(', ')}
                    {inv.discountInr > 0 && <div className="text-[11px] text-amber-700">Disc: -{formatInr(inv.discountInr)} ({inv.discountReason})</div>}
                  </td>
                  <td className="px-3 py-2.5 text-[11px]">
                    {inv.payments.length === 0 ? '—' : inv.payments.map((p) => `${p.method} ${formatInr(p.amountInr)}${p.utrReference ? ` [${p.utrReference}]` : ''}`).join(' + ')}
                  </td>
                  <td className="px-3 py-2.5">
                    <strong>{formatInr(inv.totalInr)}</strong>
                    {inv.balanceInr > 0 && !inv.voidedAt && <div className="text-[11px] text-rose-700">Due: {formatInr(inv.balanceInr)}</div>}
                  </td>
                  <td className="px-3 py-2.5 font-bold">{inv.voidedAt ? 'VOIDED' : inv.status}</td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex gap-1">
                      <button type="button" onClick={() => void handleReprint(inv)} className="op-btn-secondary !px-2 !py-1 !text-[11px]">
                        <Printer className="h-3 w-3" /> {inv.reprintCount > 0 ? `Reprint (${inv.reprintCount})` : 'Print'}
                      </button>
                      {user?.role === 'ADMIN' && !inv.voidedAt && (
                        <button type="button" onClick={() => setVoidTarget(inv)} className="op-btn-danger !px-2 !py-1 !text-[11px]">
                          Void
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Receipt Modal */}
      {showCreate && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreate} className="op-card w-full max-w-lg space-y-3 p-5 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">Issue Receipt (Max Discount: {user?.role === 'ADMIN' ? 'Unlimited' : formatInr(user?.maxDiscountInr ?? 0)})</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            <div>
              <input type="text" placeholder="Search patient name / phone / UHID…" value={patientSearch} onChange={(e) => { setPatientSearch(e.target.value); setSelectedPatient(null); }} className="op-input" />
              {patientHits.length > 0 && !selectedPatient && (
                <div className="mt-1 max-h-28 overflow-y-auto rounded border border-slate-200 divide-y divide-slate-100">
                  {patientHits.map((p) => (
                    <button key={p.id} type="button" onClick={() => setSelectedPatient(p)} className="flex w-full justify-between px-2.5 py-1.5 text-xs hover:bg-teal-50 cursor-pointer">
                      <span className="font-semibold">{p.fullName}</span>
                      <span className="tabular-nums text-slate-500">{p.uhid}</span>
                    </button>
                  ))}
                </div>
              )}
              {selectedPatient && <p className="mt-1 text-xs font-semibold text-teal-800">Selected: {selectedPatient.fullName} ({selectedPatient.uhid})</p>}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input type="text" required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="op-input col-span-2" />
              <input type="number" required min={0} value={amount} onChange={(e) => { setAmount(e.target.value); setCashAmt(e.target.value); }} placeholder="Fee ₹" className="op-input tabular-nums" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="Discount ₹" className="op-input tabular-nums" />
              <input type="text" disabled={Number(discount) <= 0} required={Number(discount) > 0} value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} placeholder="Discount reason" className="op-input" />
            </div>

            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 space-y-2">
              <p className="text-[10px] font-bold uppercase text-slate-500">Split Payment Legs</p>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={0} value={cashAmt} onChange={(e) => setCashAmt(e.target.value)} placeholder="Cash ₹" className="op-input tabular-nums" />
                <input type="number" min={0} value={upiAmt} onChange={(e) => setUpiAmt(e.target.value)} placeholder="UPI ₹" className="op-input tabular-nums" />
                <input type="number" min={0} value={cardAmt} onChange={(e) => setCardAmt(e.target.value)} placeholder="Card ₹" className="op-input tabular-nums" />
              </div>
              {Number(upiAmt) > 0 && (
                <input type="text" required value={upiUtr} onChange={(e) => setUpiUtr(e.target.value)} placeholder="Mandatory UPI UTR Reference" className="op-input" />
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button type="button" onClick={() => setShowCreate(false)} className="op-btn-secondary">Cancel</button>
              <button type="submit" disabled={submitting} className="op-btn-primary">{submitting ? 'Issuing…' : 'Issue Sequential Receipt'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Void Modal */}
      {voidTarget && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleVoid} className="op-card w-full max-w-sm space-y-3 p-5 shadow-lg">
            <h2 className="text-sm font-bold text-rose-800">Void Receipt {voidTarget.receiptNumber}</h2>
            <p className="text-xs text-slate-600">Receipts are never deleted. Voiding preserves sequential numbering and logs your name + reason in the immutable audit log.</p>
            <textarea rows={2} required minLength={5} value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Mandatory void reason…" className="op-input" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVoidTarget(null)} className="op-btn-secondary">Cancel</button>
              <button type="submit" className="op-btn-danger">Confirm Void</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
