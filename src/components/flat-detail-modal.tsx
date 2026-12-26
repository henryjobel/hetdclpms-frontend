"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { realEstateApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Loader2, Phone, X, ExternalLink } from "lucide-react";
/* eslint-disable @typescript-eslint/no-explicit-any */

// Flat/Land click popup: full details A-Z — buyer, down payment,
// installment count, amount paid, amount due, full schedule.
const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const fmtDate = (d: any) => (d ? new Date(d).toLocaleDateString("en-GB") : "—");
const statusCls = (s: string) =>
  s === "AVAILABLE" ? "bg-green-50 text-green-700" : s === "BOOKED" ? "bg-amber-50 text-amber-700"
  : s === "HANDED_OVER" ? "bg-purple-50 text-purple-700" : s === "HOLD" ? "bg-gray-100 text-gray-600" : "bg-blue-50 text-blue-700";

export default function FlatDetailModal({ unitId, onClose }: { unitId: string | null; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [schedule, setSchedule] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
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
        if (alive) setSchedule(sched);
      } catch (e: any) {
        if (alive) setError(e?.response?.data?.error || "Could not load flat details");
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [unitId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (unitId) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [unitId, onClose]);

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
    const remaining = r.remaining != null ? num(r.remaining) : Math.max(amount - paidAmt, 0);
    const dueDate = r.dueDate ? new Date(r.dueDate) : null;
    const overdue = r.overdue === true || (remaining > 0 && dueDate != null && dueDate < new Date() && String(r.status || "").toLowerCase() !== "paid");
    return { ...r, amount, paidAmount: paidAmt, remaining, overdue,
      daysOverdue: r.daysOverdue ?? (overdue && dueDate ? Math.floor((Date.now() - +dueDate) / 86400000) : 0) };
  }).sort((a, b) => +new Date(a.dueDate || 0) - +new Date(b.dueDate || 0));
  const paidCount = rows.filter((r) => r.remaining <= 0).length;
  const overdueRows = rows.filter((r) => r.overdue);
  const next = rows.find((r) => r.remaining > 0);
  const materials = arr(data?.materialChoices);
  const status = String(data?.effectiveStatus || data?.status || "").toUpperCase();

  const stat = (label: string, value: React.ReactNode, tone = "text-gray-900") => (
    <div className="bg-gray-50 rounded-xl px-3 py-2.5">
      <p className={`text-sm font-bold ${tone}`}>{value}</p>
      <p className="text-[11px] text-gray-500">{label}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 px-3 py-6 overflow-y-auto" onClick={onClose} role="dialog" aria-modal="true" aria-label="Flat details">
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
            <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
          </div>
        </div>

        <div className="px-5 py-4 space-y-5 text-sm max-h-[calc(100vh-140px)] overflow-y-auto">
          {loading && <div className="flex justify-center py-14"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>}
          {!loading && error && <p className="text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{error}</p>}
          {!loading && data && (
            <>
              <div>
                <p className="font-bold text-gray-800 mb-2">{sale ? "Sold To (Buyer)" : booking ? "Booked By (Buyer)" : "Buyer"}</p>
                {buyer ? (
                  <div className="border border-gray-100 rounded-xl px-4 py-3 space-y-1">
                    <p className="font-bold text-gray-900">{buyer.customerName || buyer.name || "—"}</p>
                    {(buyer.customerPhone || buyer.phone) && (
                      <a href={`tel:${buyer.customerPhone || buyer.phone}`} className="inline-flex items-center gap-1 text-amber-600 hover:underline">
                        <Phone className="w-3.5 h-3.5" /> {buyer.customerPhone || buyer.phone}
                      </a>
                    )}
                    {(sale?.customerAddress || buyer.customerAddress || buyer.address) && <p className="text-gray-500">{sale?.customerAddress || buyer.customerAddress || buyer.address}</p>}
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
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ) : <p className="text-gray-500">Not sold or booked yet — no buyer.</p>}
              </div>

              <div>
                <p className="font-bold text-gray-800 mb-2">Payment A-Z</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {stat("List Price", formatCurrency(listPrice))}
                  {stat(sale ? "Sale Price (Total)" : "Sale Price", sale ? formatCurrency(total) : "—")}
                  {stat(sale ? "Downpayment" : "Booking Amount", buyer ? formatCurrency(down) : "—")}
                  {stat("Amount Paid", sale ? formatCurrency(paid) : "—", "text-green-700")}
                  {stat("Amount Due", sale ? formatCurrency(due) : "—", "text-red-600")}
                  {stat("Total Installments", rows.length ? `${rows.length}` : "—")}
                  {stat("Paid Installment", rows.length ? `${paidCount} / ${rows.length}` : "—", "text-green-700")}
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
                        <th className="p-2.5">Paid</th><th className="p-2.5">Remaining</th><th className="p-2.5">Status</th><th className="p-2.5">Paid Date</th>
                      </tr></thead>
                      <tbody>{rows.map((r: any, i: number) => (
                        <tr key={r.id || i} className={`border-b ${r.overdue ? "bg-red-50 text-red-700" : ""}`}>
                          <td className="p-2.5">{r.installmentNo ?? r.number ?? i + 1}</td>{rows.some((x: any) => x.label) && <td className="p-2.5 font-semibold">{r.label || "—"}</td>}
                          <td className="p-2.5">{fmtDate(r.dueDate)}{r.overdue ? ` (${r.daysOverdue}d overdue)` : ""}</td>
                          <td className="p-2.5">{formatCurrency(r.amount)}</td>
                          <td className="p-2.5 text-green-700">{formatCurrency(r.paidAmount)}</td>
                          <td className="p-2.5 font-semibold">{r.remaining > 0 ? formatCurrency(r.remaining) : "—"}</td>
                          <td className="p-2.5 capitalize">{r.overdue ? "overdue" : r.remaining <= 0 ? "paid" : String(r.status || "due")}</td>
                          <td className="p-2.5">{fmtDate(r.paidDate)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <p className="text-gray-500">{sale ? "No installment schedule. Enter an installment count at sale time and the schedule will be created automatically." : "The installment schedule will appear here once the flat is sold."}</p>}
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
  }, [projectId]);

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
      <FlatDetailModal unitId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
