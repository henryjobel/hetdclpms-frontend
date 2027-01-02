"use client";
import InstallmentCheques from "@/components/installment-cheques";
import { useEffect, useState } from "react";
import FlatSaleEditor from "./flat-sale-editor";
import { BookingPaymentFields, bookingPayment } from "./booking-payment-fields";
import { installmentDaysLate, ScheduleAmount, PaymentHistory, localDay, paymentTiming, hasAdvance } from "./payment-history";
import Link from "next/link";
import { realEstateApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { showToast } from "@/lib/feedback";
import { Loader2, Phone, X, ExternalLink, Pencil, Plus } from "lucide-react";
/* eslint-disable @typescript-eslint/no-explicit-any */

// Flat/Land click popup: full details A-Z — buyer, down payment,
// installment count, amount paid, amount due, full schedule.
const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const fmtDate = (d: any) => (d ? new Date(d).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" }) : "—");
const statusCls = (s: string) =>
  s === "AVAILABLE" ? "bg-green-50 text-green-700" : s === "BOOKED" ? "bg-amber-50 text-amber-700"
  : s === "HANDED_OVER" ? "bg-purple-50 text-purple-700" : s === "HOLD" ? "bg-gray-100 text-gray-600" : "bg-blue-50 text-blue-700";

interface InstallmentBalance {
  dueDate: string;
  amount: number;
  paidAmount: number;
  carriedIn?: number;
  label?: string;
}

function InstallmentBreakdown({ row, from, moving = 0 }: {
  row: InstallmentBalance;
  from?: string;
  moving?: number;
}) {
  const previous = row.carriedIn ?? 0;
  const total = Math.round((row.amount + moving - row.paidAmount) * 100) / 100;
  return (
    <section aria-label="Installment breakdown" className="mb-3 overflow-hidden rounded-xl border border-blue-200 bg-white text-sm tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-1 bg-blue-50 px-4 py-3 text-brand-ink">
        <b>{moving ? "After confirmation" : "Updated installment"}{row.label && ` / ${row.label}`}</b>
        <span className="font-semibold">Due {fmtDate(row.dueDate)}</span>
      </div>
      <dl className="space-y-2 px-4 py-3 text-gray-700">
        <div className="flex flex-wrap justify-between gap-1">
          <dt>Regular installment</dt><dd>{formatCurrency(row.amount - previous)}</dd>
        </div>
        {previous > 0 && (
          <div className="flex flex-wrap justify-between gap-1 text-brand-action">
            <dt>Carried forward{!moving && from ? ` from ${fmtDate(from)}` : ""}</dt>
            <dd>+ {formatCurrency(previous)}</dd>
          </div>
        )}
        {moving > 0 && (
          <div className="flex flex-wrap justify-between gap-1 text-brand-action">
            <dt>Moving from {fmtDate(from)}</dt><dd>+ {formatCurrency(moving)}</dd>
          </div>
        )}
        {row.paidAmount > 0 && (
          <div className="flex flex-wrap justify-between gap-1">
            <dt>Already paid</dt><dd>- {formatCurrency(row.paidAmount)}</dd>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-gray-200 pt-2 font-semibold text-brand-ink">
          <dt>Amount due on {fmtDate(row.dueDate)}</dt>
          <dd className="text-lg">{formatCurrency(total)}</dd>
        </div>
      </dl>
    </section>
  );
}

interface FlatDetailProps {
  unitId: string | null;
  onClose: () => void;
  onChanged?: () => void;
  initialScheduleId?: string;
  openSaleEditor?: boolean;
}

export default function FlatDetailModal({ unitId, onClose, onChanged, initialScheduleId, openSaleEditor }: FlatDetailProps) {
  const [revision, setRevision] = useState(0);
  const [mode, setMode] = useState<"booking" | "buyer" | "payment" | "sale" | null>(null);
  const [contact, setContact] = useState({ customerName: "", customerPhone: "", customerAddress: "" });
  const [received, setReceived] = useState("");
  const [carry, setCarry] = useState(false);
  const [scheduleId, setScheduleId] = useState("");
  const [entry, setEntry] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [data, setData] = useState<any>(null);
  const [schedule, setSchedule] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMode(null);
    setSaveError("");
    if (!unitId) { setData(null); setSchedule([]); return; }
    let alive = true;
    setLoading(true); setError(""); setData(null); setSchedule([]);
    (async () => {
      try {
        const r = await realEstateApi.getUnit(unitId);
        const d = r.data?.data ?? r.data;
        if (!alive) return;
        setData(d);
        let sched: any[] = arr(d?.installment?.schedule ?? d?.installmentSchedule ?? d?.schedule);
        const sale = d?.sale || arr(d?.sales)[0];
        if (!sched.length && sale?.id) {
          try {
            const p = await realEstateApi.getSaleInstallmentPlan(sale.id);
            const plan = p.data?.data ?? p.data;
            sched = arr(plan?.schedule ?? plan?.installments ?? plan);
          } catch { /* no plan means an empty schedule */ }
        }
        if (!alive) return;
        setSchedule(sched);
        if (openSaleEditor && revision === 0) setMode("sale");
        if (initialScheduleId && revision === 0 && sale && sched.some(row =>
          row.id === initialScheduleId && num(row.amount) > num(row.paidAmount))) {
          setReceived(localDay());
          setScheduleId(initialScheduleId);
          setMode("payment");
        }
      } catch (e: any) {
        if (alive) setError(e?.response?.data?.error || "Could not load flat details");
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [unitId, revision, initialScheduleId, openSaleEditor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !saving) onClose(); };
    if (unitId) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [unitId, onClose, saving]);

  if (!unitId) return null;

  // Canonical pick (same as backend unit-summary): cancelled sale never
  // counts, only ACTIVE booking counts — popup must match every list.
  const sale = (data?.sale && String(data.sale.status || "").toUpperCase() !== "CANCELLED" ? data.sale : null)
    || arr(data?.sales).find((x) => String(x.status || "").toUpperCase() !== "CANCELLED") || null;
  const bookings = arr(data?.bookings);
  const booking = data?.booking || bookings.find((b) => String(b.status || "").toUpperCase() === "ACTIVE") || null;
  const buyer = sale || booking;
  const ps = data?.paymentSummary || {};
  const listPrice = num(data?.listPrice ?? ps.listPrice ?? data?.price);
  const salePrice = sale ? num(ps.salePrice ?? ps.total ?? sale.saleAmount ?? sale.total) : null;
  const total = salePrice ?? listPrice;
  const down = num(ps.downPayment ?? sale?.downPayment ?? booking?.bookingAmount);
  const paid = num(ps.paid ?? sale?.paidAmount ?? sale?.paid);
  const due = ps.due != null ? num(ps.due) : sale ? num(sale.dueAmount ?? sale.due) : Math.max(total - paid, 0);
  const rows = schedule.map((r) => {
    const amount = num(r.amount), paidAmt = num(r.paidAmount ?? r.paid);
    const remaining = Math.round((r.remaining != null ? num(r.remaining) : Math.max(amount - paidAmt, 0)) * 100) / 100;
    const daysOverdue = installmentDaysLate(r.dueDate, remaining);
    return { ...r, amount, paidAmount: paidAmt, remaining, overdue: daysOverdue > 0, daysOverdue };
  }).sort((a, b) => +new Date(a.dueDate || 0) - +new Date(b.dueDate || 0));
  const paidCount = rows.filter((r) => r.remaining <= 0).length;
  const overdueRows = rows.filter((r) => r.overdue);
  const next = rows.find((r) => r.remaining > 0);
  const materials = arr(data?.materialChoices);
  const status = String(data?.effectiveStatus || data?.status || "").toUpperCase();

  const name = buyer?.customerName || buyer?.name || "";
  const phone = buyer?.customerPhone || buyer?.phone || "";
  const address = buyer?.customerAddress || buyer?.address || "";
  const buyerChanges = {
    customerName: contact.customerName.trim(),
    customerPhone: contact.customerPhone.trim(),
    customerAddress: contact.customerAddress.trim(),
  };
  const validBuyer = Object.values(buyerChanges).every(Boolean) &&
    (buyerChanges.customerName !== name || buyerChanges.customerPhone !== phone || buyerChanges.customerAddress !== address);
  const amount = Number(entry);
  const selectedRow = rows.find(row => row.id === scheduleId);
  const limit = Math.min(due, selectedRow?.remaining ?? due);
  const validAmount = Number.isFinite(amount) && amount > 0 && amount <= limit;
  const source = selectedRow || next;
  const balance = source ? Math.round((source.remaining - amount) * 100) / 100 : 0;
  const target = validAmount && balance > 0 && source?.id && !source.carriedOut
    ? rows.find(row => row.id && row.remaining > 0 && new Date(row.dueDate) > new Date(source.dueDate))
    : null;
  const advanceCount = rows.filter(hasAdvance).length;
  const allocations = [];
  if (mode === "payment" && validAmount) {
    let left = amount;
    for (const row of selectedRow ? [selectedRow] : rows) {
      if (left <= 0) break;
      if (row.remaining <= 0) continue;
      const applied = Math.min(row.remaining, left);
      allocations.push({ label: row.label || "Installment", dueDate: row.dueDate, applied });
      left = Math.round((left - applied) * 100) / 100;
    }
    if (left > 0.005) allocations.push({ label: "Sale balance outside schedule", applied: left });
  }

  function openForm(action: "booking" | "buyer" | "payment") {
    setContact({ customerName: name, customerPhone: phone, customerAddress: address });
    setEntry("");
    setReceived(localDay());
    setScheduleId("");
    setCarry(false);
    setSaveError("");
    setMode(action);
  }

  async function saveEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      if (mode === "booking") {
        if (buyer || status !== "AVAILABLE" || !validBuyer || !received || !Number.isFinite(amount) || amount < 0) return;
        const payment = bookingPayment(event.currentTarget);
        if (payment.paymentMethod === "CHEQUE" && amount <= 0) {
          setSaveError("Enter a booking amount greater than zero for a cheque.");
          return;
        }
        await realEstateApi.createBooking({
          ...buyerChanges, ...payment, projectId: data.projectId ?? data.project?.id, unitId,
          bookingDate: received, bookingAmount: amount,
        });
      } else if (mode === "buyer") {
        if (!validBuyer) return;
        if (sale) await realEstateApi.updateSale(sale.id, buyerChanges);
        else await realEstateApi.updateBooking(booking.id, buyerChanges);
      } else {
        if (!sale?.id || !validAmount) return;
        await realEstateApi.collectSale(sale.id, {
          amount, method: "CASH", expectedPaidAmount: paid, paidDate: received,
          scheduleId: carry && target ? source.id : scheduleId || undefined,
          carryForward: carry && target ? { targetId: target.id, balance, targetRemaining: target.remaining } : undefined,
        });
      }
    } catch (err: any) {
      setSaveError(err.response?.data?.error || (mode === "payment"
        ? "Could not confirm payment. Reopen the flat and check the balance before retrying."
        : mode === "booking" ? "Could not create booking." : "Could not save buyer details."));
      return;
    } finally {
      setSaving(false);
    }
    const paymentMessage = carry && target
      ? `Payment recorded. ${formatCurrency(balance)} moved to ${fmtDate(target.dueDate)}.`
      : "Payment recorded";
    showToast(mode === "booking" ? "Customer and booking saved" : mode === "buyer" ? "Buyer details updated" : paymentMessage, "success");
    setMode(null);
    setRevision(value => value + 1);
    onChanged?.();
  }

  const controls = (disabled: boolean) => (
    <div className="flex flex-wrap items-center gap-2">
      <button disabled={saving || disabled} className="cursor-pointer rounded-lg bg-brand-action px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {saving ? "Saving..." : mode === "booking" ? "Confirm booking" : mode === "buyer" ? "Save buyer" : "Confirm payment"}
      </button>
      <button type="button" disabled={saving} onClick={() => setMode(null)} className="cursor-pointer px-3 py-2">Cancel</button>
      {saveError && <p role="alert" className="w-full text-red-700">{saveError}</p>}
    </div>
  );

  const stat = (label: string, value: React.ReactNode, tone = "text-gray-900") => (
    <div className="bg-gray-50 rounded-xl px-3 py-2.5">
      <p className={`text-sm font-bold ${tone}`}>{value}</p>
      <p className="text-[11px] text-gray-500">{label}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 px-3 py-6 overflow-y-auto" onClick={saving ? undefined : onClose} role="dialog" aria-modal="true" aria-label="Flat details">
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">
              {data ? `${data.type || "Flat"} ${data.unitNo || ""}` : "Flat Details"}
              {status && <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-semibold align-middle ${statusCls(status)}`}>{status.replace("_", " ")}</span>}
            </h3>
            {data && <p className="text-sm text-gray-500">{data.project?.name || ""}{data.floor ? ` · Floor ${data.floor}` : ""}{data.size ? ` · ${data.size} ${data.sizeUnit || ""}` : ""}{data.facing ? ` · ${data.facing}` : ""}{data.block?.name ? ` · Block ${data.block.name}` : ""}{data.road?.name ? ` · Road ${data.road.name}` : ""}</p>}
          </div>
          <div className="flex items-center gap-2">
            {data && <Link href={`/real-estate/units/${unitId}`} className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 hover:underline"><ExternalLink className="w-3.5 h-3.5" /> Full Page</Link>}
            <button disabled={saving} onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
          </div>
        </div>

        <div className="px-5 py-4 space-y-5 text-sm max-h-[calc(100vh-140px)] overflow-y-auto">
          {loading && <div className="flex justify-center py-14"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>}
          {!loading && error && <p className="text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>}
          {!loading && data && mode === "sale" && (
            <FlatSaleEditor unitId={unitId} projectId={data.projectId ?? data.project?.id}
              sale={sale} booking={booking} listPrice={listPrice} rows={rows}
              planVersion={data.installment?.updatedAt ?? null} saving={saving} setSaving={setSaving}
              onCancel={() => setMode(null)} onSaved={() => {
                setMode(null); setRevision(v => v + 1); onChanged?.();
              }} />
          )}
          {!loading && data && mode !== "sale" && (
            <>
              {!mode && (sale || booking || status === "AVAILABLE") && (
                <div className="flex flex-col gap-2 sm:flex-row">
                {!buyer && status === "AVAILABLE" && (
                  <button onClick={() => openForm("booking")} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand-action px-4 py-3 font-semibold text-brand-action">
                    <Plus size={16}/> Add customer &amp; book unit
                  </button>
                )}
                <button disabled={!sale && booking?.paymentMethod === "CHEQUE" && booking.cheque?.status !== "CLEARED"} onClick={() => setMode("sale")} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-action px-4 py-3 font-semibold text-white hover:bg-brand-ink disabled:opacity-60">
                  {sale ? <Pencil size={16}/> : <Plus size={16}/>}
                  {sale ? (due && !rows.length ? "Set up installments" : "Edit sale & installments") :
                    booking ? "Convert booking to sale" : "Sell unit & set installments"}
                </button>
                </div>
              )}
              {!mode && !sale && booking?.paymentMethod === "CHEQUE" && booking.cheque?.status !== "CLEARED" && (
                <p>Clear the booking cheque in the <Link href="/accounts/cheques" className="text-brand-action underline">cheque register</Link> to convert this booking to a sale.</p>
              )}
              <div>
                <p className="font-bold text-gray-800 mb-2">{mode === "booking" ? "New booking" : sale ? "Sold To (Buyer)" : booking ? "Booked By (Buyer)" : "Buyer"}</p>
                {buyer || mode === "booking" ? (
                  <div className="border border-gray-100 rounded-xl px-4 py-3 space-y-1">
                    {mode === "buyer" || mode === "booking" ? (
                      <form onSubmit={saveEntry} className="space-y-3 pb-2">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="font-medium">Customer name
                            <input autoFocus required maxLength={200} value={contact.customerName} disabled={saving}
                              onChange={event => setContact({ ...contact, customerName: event.target.value })}
                              className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2" />
                          </label>
                          <label className="font-medium">Phone number
                            <input type="tel" required maxLength={50} value={contact.customerPhone} disabled={saving}
                              onChange={event => setContact({ ...contact, customerPhone: event.target.value })}
                              className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2" />
                          </label>
                          <label className="font-medium sm:col-span-2">Address
                            <textarea required rows={2} maxLength={500} value={contact.customerAddress} disabled={saving}
                              onChange={event => setContact({ ...contact, customerAddress: event.target.value })}
                              className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2" />
                          </label>
                        </div>
                        {mode === "booking" && (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="font-medium">Booking date
                              <input type="date" required value={received} disabled={saving} onChange={e => setReceived(e.target.value)}
                                className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2" />
                            </label>
                            <label className="font-medium">Booking amount (BDT)
                              <input type="number" min="0" step="0.01" placeholder="0" value={entry} disabled={saving} onChange={e => setEntry(e.target.value)}
                                className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2" />
                            </label>
                            <BookingPaymentFields disabled={saving} />
                          </div>
                        )}
                        {controls(!validBuyer)}
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-gray-900 break-words">{name || "—"}</p>
                        {buyer.id && !mode && (
                          <button onClick={() => openForm("buyer")} className="flex cursor-pointer items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-brand-action">
                            <Pencil size={14} /> Edit buyer
                          </button>
                        )}
                      </div>
                    )}
                    {buyer && mode !== "buyer" && (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 py-1">
                        <dt className="text-gray-500">Phone</dt>
                        <dd>{phone ? (
                          <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-brand-action hover:underline">
                            <Phone size={14} /> {phone}
                          </a>
                        ) : "Not provided"}</dd>
                        <dt className="text-gray-500">Address</dt>
                        <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{address || "Not provided"}</dd>
                      </dl>
                    )}
                    {sale?.saleDate && <p className="text-gray-500">Sale date: {fmtDate(sale.saleDate)}</p>}
                    {!sale && booking?.bookingDate && <p className="text-gray-500">Booking date: {fmtDate(booking.bookingDate)}{booking.status ? ` · ${booking.status}` : ""}</p>}
                    {bookings.length > 0 && (
                      <div className="pt-2 border-t border-gray-100">
                        <p className="text-xs font-semibold text-gray-500 mb-1">Bookings</p>
                        {bookings.map((b: any, i: number) => (
                          <p key={b.id || i} className="text-xs text-gray-600">
                            {b.customerName}{b.customerPhone ? ` · ${b.customerPhone}` : ""} · {b.status}
                            {b.bookingDate ? ` · ${fmtDate(b.bookingDate)}` : ""}
                            {b.bookingAmount != null ? ` · ${formatCurrency(num(b.bookingAmount))}` : ""}
                            {b.paymentMethod === "CASH" && " · Cash"}
                            {b.cheque && <span className="block">Cheque #{b.cheque.chequeNo} · {b.cheque.issuingBank} · {fmtDate(b.cheque.chequeDate)} · {b.cheque.status}</span>}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ) : <p className="text-gray-500">Not sold or booked yet — no buyer.</p>}
              </div>

              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-gray-800">Payments</h4>
                  {sale?.id && due > 0 && !mode && (
                    <button onClick={() => openForm("payment")} className="flex cursor-pointer items-center gap-2 rounded-lg bg-brand-action px-4 py-2 font-semibold text-white hover:bg-brand-ink">
                      <Plus size={16} /> Record cash
                    </button>
                  )}
                </div>
                {!mode && rows.filter(row => row.carriedIn > 0 && row.remaining > 0).map(row => {
                  const sources = rows.filter(item => item.carriedToDate &&
                    new Date(item.carriedToDate).getTime() === new Date(row.dueDate).getTime());
                  return <InstallmentBreakdown key={row.id} row={row}
                    from={sources.length === 1 ? sources[0].dueDate : undefined} />;
                })}
                {advanceCount > 0 && !mode && (
                  <div className="mb-3 max-h-52 overflow-y-auto rounded-xl bg-green-50 px-4 py-3 text-green-800">
                    <b>Advance payments</b>
                    {rows.filter(hasAdvance).map((row, index) => (
                      <div key={row.id || index} className="mt-2 flex flex-wrap justify-between gap-2 border-t border-green-100 pt-2">
                        <div>{row.label || "Installment"}<br />Due {fmtDate(row.dueDate)}
                          <p className="text-xs">{row.remaining > 0 ? "Remaining " + formatCurrency(row.remaining) : "Fully paid"}</p>
                        </div>
                        <PaymentHistory row={row} earlyOnly />
                      </div>
                    ))}
                  </div>
                )}
                {sale && data.installment?.id && due > 0 && (!mode || mode === "payment") &&
                  <InstallmentCheques schedule={rows} initialScheduleId={scheduleId || initialScheduleId} planId={data.installment.id} due={due} onSaved={() => { setMode(null); setRevision(v => v+1); onChanged?.(); }} />}
                {mode === "payment" && (
                  <form onSubmit={saveEntry} className="mb-4 space-y-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block font-semibold">Payment date
                        <input type="date" required max={localDay()} value={received} disabled={saving}
                          onChange={event => setReceived(event.target.value)}
                          className="mt-1 block w-full rounded-lg border border-blue-200 bg-white px-3 py-2" />
                      </label>
                      {next && (
                        <label className="block min-w-0 font-semibold">Apply payment to
                          <select value={scheduleId} disabled={saving} onChange={event => { setScheduleId(event.target.value); setCarry(false); }}
                            className="mt-1 block w-full rounded-lg border border-blue-200 bg-white px-3 py-2">
                            <option value="">Oldest unpaid first</option>
                            {rows.filter(row => row.id && row.remaining > 0).map(row => (
                              <option key={row.id} value={row.id}>
                                {row.label || "Installment"} / {fmtDate(row.dueDate)} / {formatCurrency(row.remaining)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                    <label className="block font-semibold">Cash received (BDT)
                      <input autoFocus required type="number" min="0.01" step="0.01" max={limit} disabled={saving}
                        value={entry} onChange={event => { setEntry(event.target.value); setCarry(false); }} placeholder="Enter amount"
                        className="mt-1 block w-full rounded-lg border border-blue-200 bg-white px-3 py-2" />
                    </label>
                    {next && (
                      <button type="button" disabled={saving} onClick={() => setEntry(String(Math.min((selectedRow || next).remaining, due)))}
                        className="cursor-pointer text-sm font-semibold text-brand-action underline">
                        Use {selectedRow ? "selected" : "next"} installment balance ({formatCurrency(Math.min((selectedRow || next).remaining, due))})
                      </button>
                    )}
                    {selectedRow && received && <p className="font-medium text-brand-action">Due {fmtDate(selectedRow.dueDate)} / {paymentTiming(received, selectedRow.dueDate)}</p>}
                    {entry && !validAmount && <p role="alert" className="text-red-700">Enter a positive amount up to {formatCurrency(limit)}.</p>}
                    {allocations.map(({ label, applied, dueDate }, index) => (
                      <p key={index} className="flex flex-wrap justify-between gap-2"><span>{label}
                        {dueDate && received && !selectedRow && <span className="block text-xs text-brand-action">Due {fmtDate(dueDate)} / {paymentTiming(received, dueDate)}</span>}
                      </span><b>{formatCurrency(applied)}</b></p>
                    ))}
                    {target && (
                      <div className="rounded-lg border border-blue-200 bg-white p-3">
                        <label className="flex cursor-pointer items-start gap-2 font-semibold text-brand-ink">
                          <input type="checkbox" checked={carry} disabled={saving}
                            className="mt-0.5 size-4 shrink-0 accent-brand-action"
                            onChange={event => setCarry(event.target.checked)} />
                          Add {formatCurrency(balance)} to the installment due {fmtDate(target.dueDate)}
                        </label>
                        {carry ? (
                          <div className="mt-3" aria-live="polite">
                            <InstallmentBreakdown row={target} from={source.dueDate} moving={balance} />
                          </div>
                        ) : (
                          <p className="mt-2 pl-6 text-xs text-gray-600">
                            {formatCurrency(balance)} stays due on {fmtDate(source.dueDate)}.
                            {" "}Select this option to increase the next payment from {formatCurrency(target.remaining)} to {formatCurrency(target.remaining + balance)}.
                          </p>
                        )}
                      </div>
                    )}
                    {validAmount && <p className="border-t border-blue-200 pt-2 text-xs text-gray-600">Total sale balance after payment <b>{formatCurrency(due - amount)}</b></p>}
                    {controls(!validAmount || !received || received > localDay())}
                  </form>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {stat("List Price", formatCurrency(listPrice))}
                  {stat(sale ? "Sale Price (Total)" : "Sale Price", sale ? formatCurrency(total) : "—")}
                  {stat(sale ? "Downpayment" : "Booking Amount", buyer ? formatCurrency(down) : "—")}
                  {stat("Amount Paid", sale ? formatCurrency(paid) : "—", "text-green-700")}
                  {stat("Amount Due", sale ? formatCurrency(due) : "—", "text-red-600")}
                  {stat("Total Installments", rows.length ? `${rows.length}` : "—")}
                  {stat("Settled installments", rows.length ? `${paidCount} / ${rows.length}` : "—", "text-green-700")}
                  {stat("Remaining Installments", rows.length ? `${rows.length - paidCount}` : "—", "text-red-600")}
                  {stat("Overdue Installment", overdueRows.length ? `${overdueRows.length} · ${formatCurrency(overdueRows.reduce((a, r) => a + r.remaining, 0))}` : "None", overdueRows.length ? "text-red-600" : "text-green-700")}
                </div>
                {sale && total > 0 && (
                  <div className="mt-3">
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-green-500 rounded-full" style={{ width: `${Math.min(100, Math.round((paid / total) * 100))}%` }} />
                    </div>
                    <p className="text-xs text-gray-400 mt-1">{Math.min(100, Math.round((paid / total) * 100))}% paid</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-gray-600">
                  <p>Next Installment: <b>{next ? `${fmtDate(next.dueDate)} (${formatCurrency(next.remaining)})` : ps.nextDueDate ? `${fmtDate(ps.nextDueDate)}${ps.nextDueAmount ? ` (${formatCurrency(num(ps.nextDueAmount))})` : ""}` : "—"}</b></p>
                  <p>Last Payment: <b>{fmtDate(ps.lastPaymentDate)}</b></p>
                  {data.description && <p className="text-gray-500">{data.description}</p>}
                </div>
              </div>

              <div>
                <p className="font-bold text-gray-800 mb-2">Installment Schedule {rows.length ? `(${rows.length})` : ""}</p>
                {rows.length ? (
                  <div className="border border-gray-100 rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-sm min-w-[560px]">
                      <thead className="sticky top-0 bg-gray-50"><tr className="text-left text-gray-500 border-b">
                        <th className="p-2.5">#</th>{rows.some((r: any) => r.label) && <th className="p-2.5">Milestone</th>}<th className="p-2.5">Due Date</th><th className="p-2.5">Amount</th>
                        <th className="p-2.5">Paid</th><th className="p-2.5">Remaining</th><th className="p-2.5">Status</th><th className="p-2.5">Payment history</th>
                      </tr></thead>
                      <tbody>{rows.map((r: any, i: number) => (
                        <tr key={r.id || i} className={`border-b ${r.overdue ? "bg-red-50 text-red-700" : ""}`}>
                          <td className="p-2.5">{r.installmentNo ?? r.number ?? i + 1}</td>{rows.some((x: any) => x.label) && <td className="p-2.5 font-semibold">{r.label || "—"}</td>}
                          <td className="p-2.5">{fmtDate(r.dueDate)}{r.overdue ? ` (${r.daysOverdue}d overdue)` : ""}</td>
                          <td className="p-2.5"><ScheduleAmount row={r} /></td>
                          <td className="p-2.5 text-green-700">{formatCurrency(r.paidAmount)}</td>
                          <td className="p-2.5 font-semibold">{r.remaining > 0 ? formatCurrency(r.remaining) : "—"}</td>
                          <td className="p-2.5 capitalize">{r.overdue ? "overdue" : r.remaining <= 0 ? (r.carriedOut ? "Carried forward" : "paid") : String(r.status || "due")}</td>
                          <td className="p-2.5"><PaymentHistory row={r} /></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <p className="text-gray-500">{sale ? (due ? "Use Set up installments above to schedule the balance." : "Fully paid. No installments due.") : "The installment schedule will appear here once the flat is sold."}</p>}
              </div>

              {materials.length > 0 && (
                <div>
                  <p className="font-bold text-gray-800 mb-2">Material Choices ({materials.length})</p>
                  {materials.map((m: any, i: number) => (
                    <div key={m.id || i} className="flex justify-between border border-gray-100 rounded-xl px-4 py-2.5 mb-2">
                      <span><b className="capitalize">{m.category || "Material"}</b> · {m.itemName || m.item || m.title || m.choice || "—"}
                        {m.note ? <span className="block text-xs text-gray-400">{m.note}</span> : null}</span>
                      <span className="text-xs font-semibold text-gray-500 capitalize">{String(m.status || "").toLowerCase()}{num(m.extraCost ?? m.cost) ? ` · ${formatCurrency(num(m.extraCost ?? m.cost))}` : ""}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Real flat/land grid for a project page — clicking opens the popup above.
export function ProjectFlatGrid({ projectId }: { projectId: string }) {
  const [revision, setRevision] = useState(0);
  const [units, setUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    realEstateApi.getUnits({ projectId })
      .then((r) => { if (alive) setUnits(arr(r.data?.data ?? r.data)); })
      .catch(() => { if (alive) setUnits([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [projectId, revision]);

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>;
  if (!units.length) return (
    <div className="text-center py-12 text-gray-400 text-sm">
      This project has no flat/land units yet. Add a flat from the Flats tab, or add a unit in the Real Estate module.
    </div>
  );
  const counts = { SOLD:0, BOOKED:0, AVAILABLE:0 } as Record<string,number>;
  units.forEach((u)=>{ const st=String(u.effectiveStatus||u.status||"").toUpperCase(); if(st in counts) counts[st]++; });
  const barCls=(st:string)=> st==="AVAILABLE"?"from-emerald-400 to-teal-500":st==="BOOKED"?"from-amber-400 to-orange-500":st==="HANDED_OVER"?"from-purple-500 to-violet-600":"from-blue-500 to-indigo-600";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {[["SOLD",counts.SOLD,"bg-blue-600"],["BOOKED",counts.BOOKED,"bg-amber-500"],["AVAILABLE",counts.AVAILABLE,"bg-emerald-500"]].map(([l,n,c]:any)=>(
          <span key={l} className="inline-flex items-center gap-2 rounded-full bg-slate-900 text-white pl-2 pr-3 py-1.5 text-xs font-bold shadow"><span className={`w-5 h-5 rounded-full ${c} flex items-center justify-center text-[11px]`}>{n}</span>{l}</span>
        ))}
        <span className="text-xs text-slate-400 ml-1">Click a flat/land unit to see full details — buyer, down payment, installments, paid/due and schedule.</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {units.map((u) => {
          const s = u.sale || arr(u.sales).find((x: any) => String(x.status || "").toUpperCase() !== "CANCELLED")
            || u.booking || arr(u.bookings).find((x: any) => String(x.status || "").toUpperCase() === "ACTIVE");
          const st = String(u.effectiveStatus || u.status || "").toUpperCase();
          const listP = num(u.listPrice ?? u.price);
          const saleP = u.salePrice != null ? num(u.salePrice) : (u.sale?.saleAmount != null ? num(u.sale.saleAmount) : null);
          const paidAmt = num(s?.paidAmount ?? s?.paid); const totalAmt = saleP ?? listP;
          const pct = totalAmt && paidAmt ? Math.min(100, Math.round((paidAmt/totalAmt)*100)) : 0;
          return (
            <button key={u.id} onClick={() => setSelected(u.id)} title="View full details"
              className="group relative overflow-hidden rounded-3xl border border-slate-200/80 p-5 text-left bg-white shadow-[0_6px_24px_rgba(15,23,42,0.06)] hover:shadow-[0_20px_44px_rgba(15,23,42,0.14)] hover:-translate-y-1 transition-all duration-300">
              <div className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${barCls(st)}`} />
              <div className="flex items-start justify-between gap-2">
                <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{u.type || "FLAT"}</p><p className="text-xl font-extrabold tracking-tight text-slate-900 mt-0.5">{u.unitNo}</p></div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wide ${statusCls(st)}`}>{st.replace("_", " ")}</span>
              </div>
              <p className="text-xs text-slate-500 mt-3 tabular-nums">{u.floor ? `Floor ${u.floor}` : ""}{u.floor&&u.size?" · ":""}{u.size ? `${u.size} ${u.sizeUnit || ""}` : ""}</p>
              <p className="mt-2"><span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">List Price</span><span className="font-extrabold text-slate-900 tabular-nums">{formatCurrency(listP)}</span>{saleP != null && saleP !== listP ? <span className="block text-xs text-slate-500 font-semibold mt-0.5">Sale {formatCurrency(saleP)}</span> : null}</p>
              {s && paidAmt>0 && <div className="mt-3"><div className="flex justify-between text-[11px] font-bold"><span className="text-emerald-600">Paid {pct}%</span><span className="text-slate-400 tabular-nums">{formatCurrency(paidAmt)}</span></div><div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500" style={{width:`${pct}%`}}/></div></div>}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2.5">
                {s ? <><span className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-slate-700 to-slate-900 text-white flex items-center justify-center font-extrabold text-xs">{(s.customerName||"?").charAt(0)}</span><span className="min-w-0"><span className="block text-xs font-bold text-slate-700 truncate">{s.customerName}</span>{s.dueAmount != null ? <span className="block text-[11px] text-rose-600 font-bold tabular-nums">Due {formatCurrency(num(s.dueAmount))}</span> : null}</span></> : <span className="text-xs text-slate-400 font-semibold">No buyer yet</span>}
              </div>
            </button>
          );
        })}
      </div>
      <FlatDetailModal unitId={selected} onChanged={() => setRevision(value => value + 1)} onClose={() => setSelected(null)} />
    </>
  );
}
