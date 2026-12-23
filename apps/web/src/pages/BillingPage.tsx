import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Banknote, Plus, Printer, RefreshCw, RotateCcw, X } from 'lucide-react';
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

const STATUS_BADGE: Record<string, string> = {
  PAID: 'op-badge-emerald',
  PARTIAL: 'op-badge-amber',
  UNPAID: 'op-badge-rose',
  REFUNDED: 'op-badge-slate',
  WAIVED: 'op-badge-teal',
};

export function BillingPage() {
  const { user } = useAuth();
  const [date, setDate] = useState(todayIstIso);
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [drawer, setDrawer] = useState<CashDrawerReportDto | null>(null);
  const [settings, setSettings] = useState<HospitalSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string; printInv?: InvoiceDto } | null>(null);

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

  // Collect Balance Modal
  const [payTarget, setPayTarget] = useState<InvoiceDto | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [payAmt, setPayAmt] = useState('');
  const [payUtr, setPayUtr] = useState('');

  // Refund Modal
  const [refundTarget, setRefundTarget] = useState<InvoiceDto | null>(null);
  const [refundAmt, setRefundAmt] = useState('');
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('CASH');
  const [refundReason, setRefundReason] = useState('');

  // Void Modal
  const [voidTarget, setVoidTarget] = useState<InvoiceDto | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Print Target
  const [printTarget, setPrintTarget] = useState<InvoiceDto | null>(null);
  const [printTick, setPrintTick] = useState(0);
  const [showReport, setShowReport] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const netPayable = Math.max(0, Number(amount || 0) - Number(discount || 0));
  const totalTendered = Number(cashAmt || 0) + Number(upiAmt || 0) + Number(cardAmt || 0);
  const liveBalance = netPayable - totalTendered;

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreate(false);
        setPayTarget(null);
        setRefundTarget(null);
        setVoidTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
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
    } finally {
      setLoading(false);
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

  const handleAmountChange = (val: string) => {
    setAmount(val);
    const nextNet = Math.max(0, Number(val || 0) - Number(discount || 0));
    setCashAmt(String(nextNet));
    setUpiAmt('0');
    setCardAmt('0');
  };

  const handleDiscountChange = (val: string) => {
    setDiscount(val);
    const nextNet = Math.max(0, Number(amount || 0) - Number(val || 0));
    const nonCash = Number(upiAmt || 0) + Number(cardAmt || 0);
    setCashAmt(String(Math.max(0, nextNet - nonCash)));
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedPatient) {
      setFeedback({ type: 'err', text: 'Select a patient first.' });
      return;
    }
    if (totalTendered > netPayable) {
      setFeedback({
        type: 'err',
        text: `Split payments (${formatInr(totalTendered)}) exceed net payable (${formatInr(netPayable)}).`,
      });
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
        idemKey,
      );
      setShowCreate(false);
      setSelectedPatient(null);
      setPatientSearch('');
      setAmount('500');
      setCashAmt('500');
      setDiscount('0');
      setDiscountReason('');
      setUpiAmt('0');
      setUpiUtr('');
      setCardAmt('0');
      setIdemKey(createIdempotencyKey('rcp'));
      setFeedback({
        type: 'ok',
        text: `Receipt ${inv.receiptNumber} issued (${formatInr(inv.totalInr)} • ${inv.status}).`,
        printInv: inv,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Billing failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollectBalance = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget || submitting) return;
    setSubmitting(true);
    try {
      const updated = await opdApi.invoices.addPayment(payTarget.id, {
        method: payMethod,
        amountInr: Number(payAmt),
        ...(payMethod === 'UPI' ? { utrReference: payUtr.trim() } : {}),
      });
      setPayTarget(null);
      setPayAmt('');
      setPayUtr('');
      setFeedback({
        type: 'ok',
        text: `Payment recorded on ${updated.receiptNumber}. Remaining balance: ${formatInr(updated.balanceInr)}.`,
        printInv: updated,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Payment failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefund = async (e: FormEvent) => {
    e.preventDefault();
    if (!refundTarget || submitting) return;
    setSubmitting(true);
    try {
      const updated = await opdApi.invoices.refund(refundTarget.id, {
        amountInr: Number(refundAmt),
        method: refundMethod,
        reason: refundReason.trim(),
      });
      setRefundTarget(null);
      setRefundAmt('');
      setRefundReason('');
      setFeedback({
        type: 'ok',
        text: `Refund of ${formatInr(Number(refundAmt))} logged for ${updated.receiptNumber}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Refund failed' });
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
          <h1 className="text-lg font-extrabold tracking-tight text-[#17201e]">Billing &amp; Cash Counter</h1>
          <p className="text-xs text-[#58635f]">Split Cash/UPI/Card • Balance collection • Sequential gapless receipts • Zero delete</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="op-input !w-auto font-mono" />
          <button type="button" onClick={() => setShowReport((v) => !v)} className="op-btn-secondary">
            {showReport ? 'Hide EOD Report' : 'EOD Cash Drawer'}
          </button>
          <button type="button" onClick={() => void loadData()} className="op-btn-secondary" aria-label="Refresh">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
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
        <div
          className={`no-print flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440]'
              : 'border-[#f2b8b5] bg-[#fef0ee] text-[#912018]'
          }`}
        >
          <span>{feedback.text}</span>
          <div className="flex items-center gap-2">
            {feedback.printInv && (
              <button
                type="button"
                onClick={() => {
                  setPrintTarget(feedback.printInv!);
                  setPrintTick((t) => t + 1);
                }}
                className="op-btn-secondary !py-0.5 !px-2 !text-[11px]"
              >
                <Printer className="h-3 w-3" /> Print Now
              </button>
            )}
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Cash Drawer Summary */}
      {drawer && (
        <div className={`op-card p-4 ${showReport ? 'print:block print-a4' : 'no-print'}`}>
          <div className="hidden print:block mb-3 border-b-2 border-slate-900 pb-2">
            <p className="text-base font-bold">{settings?.name ?? 'VitalCare Hospital'}</p>
            <p className="text-[11px]">{settings?.address ?? ''}</p>
            <p className="text-[10px]">Printed: {formatIstDateTime(new Date().toISOString())}</p>
          </div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#17201e]">End-of-Day Cash Drawer Summary ({drawer.date})</h2>
            <button
              type="button"
              onClick={() => {
                setPrintTarget(null);
                setShowReport(true);
                setPrintTick((t) => t + 1);
              }}
              className="no-print op-btn-secondary !py-1 !text-[11px]"
            >
              <Printer className="h-3.5 w-3.5" /> Print Shift Report
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6 text-xs tabular-nums">
            <div className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5"><p className="text-[10px] font-semibold uppercase text-[#58635f]">Cash</p><p className="mt-0.5 text-base font-bold">{formatInr(drawer.collectedCashInr)}</p></div>
            <div className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5"><p className="text-[10px] font-semibold uppercase text-[#58635f]">UPI</p><p className="mt-0.5 text-base font-bold">{formatInr(drawer.collectedUpiInr)}</p></div>
            <div className="rounded-md border border-[#e5dfd3] bg-[#faf8f4] p-2.5"><p className="text-[10px] font-semibold uppercase text-[#58635f]">Card</p><p className="mt-0.5 text-base font-bold">{formatInr(drawer.collectedCardInr)}</p></div>
            <div className="rounded-md border border-[#ecc88e] bg-[#fdf4e3] p-2.5"><p className="text-[10px] font-semibold uppercase text-[#92400e]">Discounts</p><p className="mt-0.5 text-base font-bold text-[#92400e]">{formatInr(drawer.totalDiscountsInr)}</p></div>
            <div className="rounded-md border border-[#f2b8b5] bg-[#fef0ee] p-2.5"><p className="text-[10px] font-semibold uppercase text-[#912018]">Pending Dues</p><p className="mt-0.5 text-base font-bold text-[#912018]">{formatInr(drawer.pendingDuesInr)}</p></div>
            <div className="rounded-md border border-[#9cc7bd] bg-[#eaf3f0] p-2.5"><p className="text-[10px] font-semibold uppercase text-[#0f5c52]">Net Handover</p><p className="mt-0.5 text-base font-bold text-[#0f2a26]">{formatInr(drawer.netHandoverInr)}</p></div>
          </div>
        </div>
      )}

      {/* Printable 80mm/A5 Receipt */}
      {printTarget && (
        <div className="hidden print:block print-80mm p-4 border border-slate-400 text-xs">
          <p className="text-center font-bold text-sm">{settings?.name ?? 'VitalCare Hospital'}</p>
          <p className="text-center text-[10px]">{settings?.address ?? ''}</p>
          <p className="text-center text-[10px]">Ph: {settings?.phone ?? '—'}</p>
          <div className="my-2 border-t border-dashed border-slate-900" />
          {printTarget.voidedAt && (
            <p className="text-center font-bold border-2 border-slate-900 py-0.5 mb-2">VOIDED RECEIPT</p>
          )}
          {printTarget.reprintCount > 0 && (
            <p className="text-center font-bold border border-slate-900 py-0.5 mb-2">DUPLICATE COPY (#{printTarget.reprintCount})</p>
          )}
          <p><strong>Receipt:</strong> {printTarget.receiptNumber}</p>
          <p><strong>Date:</strong> {formatIstDateTime(printTarget.createdAt)}</p>
          <p><strong>Patient:</strong> {printTarget.patientName} ({printTarget.patientUhid})</p>
          <div className="my-2 border-t border-dashed border-slate-900" />
          {printTarget.lineItems.map((i, idx) => (
            <div key={idx} className="flex justify-between gap-2">
              <span>{i.description}</span>
              <span className="tabular-nums shrink-0">{formatInr(i.amountInr)}</span>
            </div>
          ))}
          {printTarget.discountInr > 0 && (
            <div className="flex justify-between gap-2"><span>Discount ({printTarget.discountReason})</span><span className="tabular-nums shrink-0">-{formatInr(printTarget.discountInr)}</span></div>
          )}
          <div className="my-2 border-t border-dashed border-slate-900" />
          <div className="flex justify-between font-bold"><span>TOTAL</span><span className="tabular-nums">{formatInr(printTarget.totalInr)}</span></div>
          {printTarget.payments.map((p) => (
            <div key={p.id} className="flex justify-between gap-2 text-[10px]">
              <span>{p.method}{p.utrReference ? ` (${p.utrReference})` : ''}</span>
              <span className="tabular-nums shrink-0">{formatInr(p.amountInr)}</span>
            </div>
          ))}
          <div className="my-2 border-t border-dashed border-slate-900" />
          <p className="mt-2 text-center text-[10px]">Status: {printTarget.voidedAt ? 'VOIDED' : printTarget.status}{printTarget.voidReason ? ` (VOID: ${printTarget.voidReason})` : ''}</p>
          <p className="mt-1 text-center text-[9px]">Printed: {formatIstDateTime(new Date().toISOString())}</p>
        </div>
      )}

      {/* Invoices Table */}
      <div className="no-print op-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#e5dfd3] bg-[#faf8f4] text-[10px] font-bold uppercase tracking-wider text-[#58635f]">
            <tr>
              <th className="px-3 py-2.5">Receipt #</th>
              <th className="px-3 py-2.5">Patient</th>
              <th className="px-3 py-2.5">Items / Discount</th>
              <th className="px-3 py-2.5">Payments</th>
              <th className="px-3 py-2.5">Total / Due</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eee9de] tabular-nums">
            {loading ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-[#58635f]">Loading receipts…</td></tr>
            ) : invoices.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-[#58635f]">No receipts on {date}.</td></tr>
            ) : (
              invoices.map((inv) => {
                const refundable = Math.max(0, inv.paidInr - inv.refundedInr);
                return (
                  <tr key={inv.id} className={inv.voidedAt ? 'bg-[#f5f2ec] text-[#868f8b]' : 'hover:bg-[#faf8f4]'}>
                    <td className="px-3 py-2.5 font-bold whitespace-nowrap">{inv.receiptNumber}</td>
                    <td className="px-3 py-2.5 font-sans">
                      <span className="font-semibold text-[#17201e]">{inv.patientName}</span>
                      <div className="font-mono text-[11px] text-[#58635f]">{inv.patientUhid}</div>
                    </td>
                    <td className="px-3 py-2.5 font-sans">
                      {inv.lineItems.map((i) => i.description).join(', ')}
                      {inv.discountInr > 0 && (
                        <div className="text-[11px] text-[#92400e]">Disc: -{formatInr(inv.discountInr)} ({inv.discountReason})</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[11px]">
                      {inv.payments.length === 0
                        ? '—'
                        : inv.payments.map((p) => `${p.method} ${formatInr(p.amountInr)}${p.utrReference ? ` [${p.utrReference}]` : ''}`).join(' + ')}
                      {inv.refundedInr > 0 && (
                        <div className="text-[#912018]">Refunded: -{formatInr(inv.refundedInr)}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <strong>{formatInr(inv.totalInr)}</strong>
                      {inv.balanceInr > 0 && !inv.voidedAt && (
                        <div className="text-[11px] font-semibold text-[#b42318]">Due: {formatInr(inv.balanceInr)}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={inv.voidedAt ? 'op-badge-slate' : (STATUS_BADGE[inv.status] ?? 'op-badge-slate')}>
                        {inv.voidedAt ? 'VOIDED' : inv.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-sans">
                      <div className="inline-flex flex-nowrap justify-end gap-1 whitespace-nowrap">
                        {!inv.voidedAt && inv.balanceInr > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(inv);
                              setPayAmt(String(inv.balanceInr));
                              setPayMethod('CASH');
                              setPayUtr('');
                            }}
                            className="op-btn-primary !px-2 !py-1 !text-[11px]"
                          >
                            <Banknote className="h-3 w-3" /> Collect
                          </button>
                        )}
                        <button type="button" onClick={() => void handleReprint(inv)} className="op-btn-secondary !px-2 !py-1 !text-[11px]">
                          <Printer className="h-3 w-3" /> {inv.reprintCount > 0 ? `Reprint (${inv.reprintCount})` : 'Print'}
                        </button>
                        {user?.role === 'ADMIN' && !inv.voidedAt && refundable > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(inv);
                              setRefundAmt(String(refundable));
                              setRefundMethod('CASH');
                              setRefundReason('');
                            }}
                            className="op-btn-secondary !px-2 !py-1 !text-[11px]"
                          >
                            <RotateCcw className="h-3 w-3" /> Refund
                          </button>
                        )}
                        {user?.role === 'ADMIN' && !inv.voidedAt && (
                          <button type="button" onClick={() => setVoidTarget(inv)} className="op-btn-danger !px-2 !py-1 !text-[11px]">
                            Void
                          </button>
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

      {/* Create Receipt Modal */}
      {showCreate && (
        <div
          className="no-print fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowCreate(false); }}
        >
          <form onSubmit={handleCreate} className="op-card w-full max-w-lg space-y-3 p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e5dfd3] pb-2">
              <h2 className="text-sm font-bold text-[#17201e]">
                Issue Receipt (Max Discount: {user?.role === 'ADMIN' ? 'Unlimited' : formatInr(user?.maxDiscountInr ?? 0)})
              </h2>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            <div>
              <input type="text" placeholder="Search patient name / phone / UHID…" value={patientSearch} onChange={(e) => { setPatientSearch(e.target.value); setSelectedPatient(null); }} className="op-input" />
              {patientHits.length > 0 && !selectedPatient && (
                <div className="mt-1 max-h-28 overflow-y-auto rounded-md border border-[#ded9ce] divide-y divide-[#eee9de]">
                  {patientHits.map((p) => (
                    <button key={p.id} type="button" onClick={() => setSelectedPatient(p)} className="flex w-full justify-between px-2.5 py-1.5 text-xs hover:bg-[#eaf3f0] cursor-pointer">
                      <span className="font-semibold">{p.fullName}</span>
                      <span className="tabular-nums text-[#58635f]">{p.uhid}</span>
                    </button>
                  ))}
                </div>
              )}
              {selectedPatient && <p className="mt-1 text-xs font-semibold text-[#0f5c52]">Selected: {selectedPatient.fullName} ({selectedPatient.uhid})</p>}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input type="text" required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="op-input col-span-2" />
              <input type="number" required min={0} value={amount} onChange={(e) => handleAmountChange(e.target.value)} placeholder="Fee ₹" className="op-input tabular-nums" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={0} value={discount} onChange={(e) => handleDiscountChange(e.target.value)} placeholder="Discount ₹" className="op-input tabular-nums" />
              <input type="text" disabled={Number(discount) <= 0} required={Number(discount) > 0} value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} placeholder="Discount reason" className="op-input" />
            </div>

            <div className="rounded-md border border-[#ded9ce] bg-[#faf8f4] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="uppercase tracking-wider text-[#58635f]">Split Payment Legs</span>
                <span className={`tabular-nums ${liveBalance < 0 ? 'text-[#b42318]' : liveBalance > 0 ? 'text-[#92400e]' : 'text-[#0d5440]'}`}>
                  Net: {formatInr(netPayable)} • {liveBalance === 0 ? 'Balanced' : liveBalance > 0 ? `Due: ${formatInr(liveBalance)}` : `Overpaid by ${formatInr(Math.abs(liveBalance))}`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={0} value={cashAmt} onChange={(e) => setCashAmt(e.target.value)} placeholder="Cash ₹" className="op-input tabular-nums" />
                <input type="number" min={0} value={upiAmt} onChange={(e) => setUpiAmt(e.target.value)} placeholder="UPI ₹" className="op-input tabular-nums" />
                <input type="number" min={0} value={cardAmt} onChange={(e) => setCardAmt(e.target.value)} placeholder="Card ₹" className="op-input tabular-nums" />
              </div>
              {Number(upiAmt) > 0 && (
                <input type="text" required value={upiUtr} onChange={(e) => setUpiUtr(e.target.value)} placeholder="Mandatory UPI UTR Reference" className="op-input" />
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#e5dfd3] pt-3">
              <button type="button" onClick={() => setShowCreate(false)} className="op-btn-secondary">Cancel</button>
              <button type="submit" disabled={submitting} className="op-btn-primary">{submitting ? 'Issuing…' : 'Issue Sequential Receipt'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Collect Balance Modal */}
      {payTarget && (
        <div
          className="no-print fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setPayTarget(null); }}
        >
          <form onSubmit={handleCollectBalance} className="op-card w-full max-w-sm space-y-3 p-5 shadow-xl">
            <h2 className="text-sm font-bold text-[#17201e]">Collect Balance — {payTarget.receiptNumber}</h2>
            <p className="text-xs text-[#58635f]">{payTarget.patientName} • Remaining Due: <strong className="tabular-nums text-[#b42318]">{formatInr(payTarget.balanceInr)}</strong></p>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className="op-input">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI (UTR required)</option>
              <option value="CARD">Card</option>
            </select>
            <input type="number" required min={1} max={payTarget.balanceInr} value={payAmt} onChange={(e) => setPayAmt(e.target.value)} placeholder="Amount ₹" className="op-input tabular-nums" />
            {payMethod === 'UPI' && (
              <input type="text" required value={payUtr} onChange={(e) => setPayUtr(e.target.value)} placeholder="Mandatory UPI UTR Reference" className="op-input" />
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayTarget(null)} className="op-btn-secondary">Cancel</button>
              <button type="submit" disabled={submitting} className="op-btn-primary">{submitting ? 'Saving…' : 'Record Payment'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Modal */}
      {refundTarget && (
        <div
          className="no-print fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setRefundTarget(null); }}
        >
          <form onSubmit={handleRefund} className="op-card w-full max-w-sm space-y-3 p-5 shadow-xl">
            <h2 className="text-sm font-bold text-[#92400e]">Refund — {refundTarget.receiptNumber}</h2>
            <p className="text-xs text-[#58635f]">
              Original receipt stays immutable. Refundable max: <strong className="tabular-nums">{formatInr(Math.max(0, refundTarget.paidInr - refundTarget.refundedInr))}</strong>
            </p>
            <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)} className="op-input">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
            </select>
            <input type="number" required min={1} max={Math.max(1, refundTarget.paidInr - refundTarget.refundedInr)} value={refundAmt} onChange={(e) => setRefundAmt(e.target.value)} placeholder="Refund amount ₹" className="op-input tabular-nums" />
            <textarea rows={2} required minLength={5} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Mandatory refund reason (audit logged)…" className="op-input" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefundTarget(null)} className="op-btn-secondary">Cancel</button>
              <button type="submit" disabled={submitting} className="op-btn-danger">{submitting ? 'Refunding…' : 'Issue Refund'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Void Modal */}
      {voidTarget && (
        <div
          className="no-print fixed inset-0 z-40 flex items-center justify-center bg-[#0a1a18]/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setVoidTarget(null); }}
        >
          <form onSubmit={handleVoid} className="op-card w-full max-w-sm space-y-3 p-5 shadow-xl">
            <h2 className="text-sm font-bold text-[#912018]">Void Receipt {voidTarget.receiptNumber}</h2>
            <p className="text-xs text-[#58635f]">Receipts are never deleted. Voiding preserves sequential numbering and logs your name + reason in the immutable audit log.</p>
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
