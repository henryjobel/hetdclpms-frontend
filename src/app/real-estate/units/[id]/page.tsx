"use client";
import InstallmentCheques from "@/components/installment-cheques";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ScheduleAmount, PaymentHistory } from "@/components/payment-history";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import FlatInfoEditor from "@/components/flat-info-editor";
import FlatSaleEditor from "@/components/flat-sale-editor";
import MaterialChoices from "@/components/material-choices";
import { realEstateApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import { Loader2, ArrowLeft, Phone } from "lucide-react";
/* eslint-disable @typescript-eslint/no-explicit-any */

// Flat detail A-Z: info + status flow, buyer, payment summary + collect,
// installment schedule, bookings, and customer material choices.
const NEXT: Record<string, string[]> = { AVAILABLE: ["BOOKED", "HOLD"], BOOKED: ["AVAILABLE", "SOLD"], SOLD: ["HANDED_OVER"], HANDED_OVER: ["SOLD"], HOLD: ["AVAILABLE"] };
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB") : "—");
const errMsg = (e: any, f: string) => e?.response?.data?.error || f;

export default function FlatDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<any>(null);
  const [materials, setMaterials] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [collectAmt, setCollectAmt] = useState("");
  const [editingBuyer, setEditingBuyer] = useState(false);
  const [buyerError, setBuyerError] = useState("");
  const [editingInfo, setEditingInfo] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await realEstateApi.getUnit(id);
      const d = r.data?.data ?? r.data;
      setData(d);
      // Materials: prefer embedded in unit detail, else hub, else list endpoint.
      let mats: any[] = Array.isArray(d?.materialChoices) ? d.materialChoices : [];
      const pid = d?.projectId || d?.project?.id;
      if (!mats.length && pid) {
        try {
          const h = await realEstateApi.getProjectHub(pid);
          const hub = h.data?.data ?? h.data;
          mats = (hub?.materialChoices || []).filter((m: any) => (m.unitId || m.unit?.id) === id);
        } catch { /* hub not live yet */ }
      }
      if (!mats.length) {
        try {
          const m = await realEstateApi.getMaterialChoices({ unitId: id });
          const list = m.data?.data ?? m.data;
          if (Array.isArray(list)) mats = list.filter((x: any) => !x.unitId || x.unitId === id);
        } catch { /* endpoint not live yet — form still works once deployed */ }
      }
      setMaterials(mats);
    } catch { showToast("Failed to load flat", "error"); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function changeStatus(status: string) {
    if (!(await confirmAction(`Change status to ${status.replace("_", " ")}?${status === "AVAILABLE" ? " Active booking will be cancelled." : ""}`, "Change Status", { confirmLabel: "Change Status" }))) return;
    setBusy(true);
    try { await realEstateApi.updateUnitStatus(id, status); showToast("Status updated", "success"); await load(); }
    catch (e: any) { showToast(errMsg(e, "Failed"), "error"); }
    finally { setBusy(false); }
  }
  async function collect(amount: number, scheduleId?: string) {
    if (!data?.sale) { showToast("This flat has no sale, so no payment can be collected", "error"); return; }
    if (!(amount > 0)) { showToast("Please enter a collect amount greater than 0", "error"); return; }
    const due = Number(data.paymentSummary?.due ?? data.sale.dueAmount ?? 0);
    if (due > 0 && amount > due) { showToast(`You cannot collect more than the due amount of ${formatCurrency(due)}`, "error"); return; }
    setBusy(true);
    try { await realEstateApi.collectSale(data.sale.id, { amount, method: "CASH", scheduleId, expectedPaidAmount: data.sale.paidAmount }); showToast("Collection recorded", "success"); setCollectAmt(""); await load(); }
    catch (e: any) { showToast(errMsg(e, "Failed"), "error"); }
    finally { setBusy(false); }
  }

  if (loading) return <MainLayout title="Flat Detail"><div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div></MainLayout>;
  if (!data) return <MainLayout title="Flat Detail"><p className="p-6 text-sm text-gray-500">Flat not found.</p></MainLayout>;
  const sale = (data.sale && data.sale.status !== "CANCELLED" ? data.sale : null)
    || (Array.isArray(data.sales) ? data.sales.find((x: any) => x.status !== "CANCELLED") : null) || null;
  const effStatus = data.effectiveStatus || data.status;
  const bookings: any[] = Array.isArray(data.bookings) ? data.bookings : [];
  const buyer = sale || data.booking || bookings.find((b) => b.status === "ACTIVE");
  const ps = data.paymentSummary;
  const schedule: any[] = data.installment?.schedule || [];
  const projectId = data.projectId || data.project?.id;

  async function saveBuyer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!buyer?.id || busy) return;
    const fields = new FormData(event.currentTarget);
    const contact = {
      customerName: String(fields.get("customerName") ?? "").trim(),
      customerPhone: String(fields.get("customerPhone") ?? "").trim(),
      customerAddress: String(fields.get("customerAddress") ?? "").trim(),
    };
    if (Object.values(contact).some(value => !value)) {
      setBuyerError("Enter a name, phone number and address.");
      return;
    }
    setBusy(true);
    setBuyerError("");
    try {
      if (sale) await realEstateApi.updateSale(sale.id, contact);
      else await realEstateApi.updateBooking(buyer.id, contact);
      await load();
      setEditingBuyer(false);
      showToast("Buyer info updated", "success");
    } catch (err) {
      setBuyerError(errMsg(err, "Could not save buyer info."));
    } finally { setBusy(false); }
  }

  return (
    <MainLayout title={`Flat ${data.unitNo}`} subtitle={`${data.project?.name || ""} · ${data.type || "FLAT"} · ${String(effStatus || "").replace("_", " ")}`}>
      <div className="flex flex-wrap gap-4 mb-4">
        {projectId && <Link href={`/projects/${projectId}`} className="inline-flex items-center gap-1 text-sm text-amber-600 hover:underline"><ArrowLeft className="w-4 h-4" /> Back to Project</Link>}
        <Link href="/real-estate/units" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:underline"><ArrowLeft className="w-4 h-4" /> Back to Units</Link>
      </div>
      {editingPlan ? <Card className="mb-4"><CardContent className="p-4">
        <FlatSaleEditor unitId={id} projectId={projectId} listPrice={Number(data.listPrice ?? data.price)}
          sale={sale} booking={data.booking || bookings.find(b => b.status === "ACTIVE")} rows={schedule}
          planVersion={data.installment?.updatedAt ?? null} saving={busy} setSaving={setBusy}
          onCancel={() => setEditingPlan(false)} onSaved={() => { setEditingPlan(false); void load(); }} />
      </CardContent></Card> : (sale || buyer || data.booking || effStatus === "AVAILABLE") && (
        <button onClick={() => setEditingPlan(true)} className="mb-4 rounded-lg bg-brand-action px-4 py-2 font-semibold text-white">
          {sale ? "Edit down payment and installments" : "Sell unit and set installments"}
        </button>
      )}
      <div className="grid md:grid-cols-3 gap-4 mb-4">
        <Card><CardHeader className="flex items-center justify-between gap-2"><CardTitle>Flat Info</CardTitle>
          {!editingInfo && <button aria-label="Edit flat info" onClick={() => setEditingInfo(true)} className="rounded-lg border px-3 py-1.5 text-sm font-semibold text-brand-action">Edit</button>}
        </CardHeader><CardContent className="text-sm space-y-1">
          {editingInfo ? <FlatInfoEditor key={id} flat={data} onCancel={() => setEditingInfo(false)}
            onSaved={() => { setEditingInfo(false); void load(); }} /> : <>
          <p>Size: {data.size ? `${data.size} ${data.sizeUnit || ""}` : "—"}</p>
          <p>Floor: {data.floor || "—"} · Facing: {data.facing || "—"}</p>
          <p>Block: {data.block?.name || "—"}{data.road?.name ? ` · Road: ${data.road.name}` : ""}</p>
          <p>List Price: <b>{formatCurrency(Number(data.listPrice ?? data.price) || 0)}</b></p>
          {sale && <p>Sale Price: <b>{formatCurrency(Number(data.salePrice ?? sale.saleAmount) || 0)}</b></p>}
          <p>Status: <b>{String(effStatus || "").replace("_", " ")}</b></p>
          {data.description && <p className="text-gray-500">{data.description}</p>}
          <div className="flex flex-wrap gap-2 pt-2">
            {(NEXT[effStatus] || []).map((s) => (
              <button key={s} disabled={busy} onClick={() => changeStatus(s)} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-xs font-medium">
                Mark {s.replace("_", " ")}
              </button>
            ))}
          </div>
          </>}
        </CardContent></Card>
        <Card><CardHeader className="flex items-center justify-between gap-2"><CardTitle>Buyer</CardTitle>
          {buyer?.id && !editingBuyer && <button aria-label="Edit buyer info" disabled={busy}
            onClick={() => { setBuyerError(""); setEditingBuyer(true); }}
            className="rounded-lg border px-3 py-1.5 text-sm font-semibold text-brand-action">Edit</button>}
        </CardHeader><CardContent className="text-sm space-y-1">
          {editingBuyer && buyer ? <form key={buyer.id} onSubmit={saveBuyer}>
            <fieldset disabled={busy} className="space-y-3">
              <label className="block">Buyer name
                <input autoFocus required maxLength={200} name="customerName" defaultValue={buyer.customerName}
                  className="mt-1 block w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="block">Phone number
                <input required type="tel" maxLength={50} name="customerPhone" defaultValue={buyer.customerPhone ?? ""}
                  className="mt-1 block w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="block">Address
                <textarea required rows={2} maxLength={500} name="customerAddress" defaultValue={buyer.customerAddress ?? ""}
                  className="mt-1 block w-full rounded-lg border px-3 py-2" />
              </label>
              {buyerError && <p role="alert" className="text-red-700">{buyerError}</p>}
              <div className="flex gap-3">
                <button className="rounded-lg bg-brand-action px-3 py-2 font-semibold text-white">{busy ? "Saving?" : "Save changes"}</button>
                <button type="button" onClick={() => setEditingBuyer(false)}>Cancel</button>
              </div>
            </fieldset>
          </form> : buyer ? <>
            <p className="font-medium">{buyer.customerName}</p>
            {buyer.customerPhone && <a href={`tel:${buyer.customerPhone}`} className="inline-flex items-center gap-1 text-amber-600 hover:underline"><Phone className="w-3.5 h-3.5" /> {buyer.customerPhone}</a>}
            <p>{sale?.customerAddress || buyer.customerAddress || ""}</p>
            {sale?.saleDate && <p className="text-gray-500">Sale date: {fmtDate(sale.saleDate)}</p>}
            {bookings.length > 0 && <div className="pt-2 border-t border-gray-100">
              <p className="text-xs font-semibold text-gray-500 mb-1">Bookings</p>
              {bookings.map((b: any, i: number) => (
                <p key={b.id || i} className="text-xs text-gray-600">
                  {b.customerName}{b.customerPhone ? ` · ${b.customerPhone}` : ""} · {b.status}
                  {b.bookingDate ? ` · ${fmtDate(b.bookingDate)}` : ""}
                  {b.bookingAmount != null ? ` · ${formatCurrency(Number(b.bookingAmount) || 0)}` : ""}
                </p>
              ))}
            </div>}
          </> : <p className="text-gray-500">No buyer yet</p>}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Payment Summary</CardTitle></CardHeader><CardContent className="text-sm space-y-1">
          {ps ? <>
            <p>List: {formatCurrency(ps.listPrice ?? data.listPrice ?? data.price)} · Sale Total: {formatCurrency(ps.total)} · Down: {formatCurrency(ps.downPayment)}</p>
            <p>Paid: <span className="text-green-700 font-medium">{formatCurrency(ps.paid)}</span> · <span className="text-red-600 font-medium">Due: {formatCurrency(ps.due)}</span></p>
            {ps.total > 0 && <div className="h-2 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-green-500 rounded-full" style={{ width: `${Math.min(100, Math.round((ps.paid / ps.total) * 100))}%` }} /></div>}
            <p>Next Installment: {fmtDate(ps.nextDueDate)} {ps.nextDueAmount ? `(${formatCurrency(ps.nextDueAmount)})` : ""}</p>
            <p>Last Payment: {fmtDate(ps.lastPaymentDate)}</p>
            {ps.due > 0 && <div className="flex gap-2 pt-2">
              <input value={collectAmt} onChange={(e) => setCollectAmt(e.target.value)} placeholder="Collect amount" type="number" min="0" step="any"
                className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg w-36" />
              <button disabled={busy} onClick={() => collect(parseFloat(collectAmt) || 0)} className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white text-xs font-medium">Collect cash</button>
            </div>}
          </> : <p className="text-gray-500">No sale yet</p>}
        </CardContent></Card>
      </div>
      <div className="mb-4">
        <MaterialChoices choices={materials} projectId={projectId} fixedUnitId={id}
          fixedCustomerName={buyer?.customerName || ""} onChanged={load}
          title={`Material Choices — Flat ${data.unitNo}`} />
      </div>
      {sale && data.installment?.id && sale.dueAmount > 0 &&
        <InstallmentCheques schedule={schedule} planId={data.installment.id} due={sale.dueAmount} onSaved={load} />}
      <Card><CardHeader><CardTitle>Installment Schedule</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {schedule.length ? (
            <table className="w-full text-sm"><thead><tr className="text-left text-gray-500 border-b">
              <th className="p-3">#</th><th className="p-3">Due Date</th><th className="p-3">Amount</th><th className="p-3">Paid</th>
              <th className="p-3">Remaining</th><th className="p-3">Status</th><th className="p-3">Payment history</th><th className="p-3"></th></tr></thead>
              <tbody>{schedule.map((r: any, i: number) => (
                <tr key={r.id || i} className={`border-b ${r.overdue ? "bg-red-50 text-red-700" : ""}`}>
                  <td className="p-3">{i + 1}</td><td className="p-3">{fmtDate(r.dueDate)}{r.overdue ? ` (${r.daysOverdue}d overdue)` : ""}</td>
                  <td className="p-3"><ScheduleAmount row={r} /></td><td className="p-3">{formatCurrency(r.paidAmount)}</td>
                  <td className="p-3">{formatCurrency(r.remaining)}</td>
                  <td className="p-3 capitalize">{r.overdue ? "overdue" : r.carriedOut && !r.remaining ? "Carried forward" : r.status}</td><td className="p-3"><PaymentHistory row={r} /></td>
                  <td className="p-3">{r.remaining > 0 && <button disabled={busy} onClick={() => collect(r.remaining, r.id)}
                    className="px-2 py-1 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white text-xs">Collect cash</button>}</td>
                </tr>))}</tbody></table>
          ) : <p className="p-6 text-sm text-gray-500">No installment schedule. Enter an installment count at sale time and the schedule will be created automatically.</p>}
        </CardContent></Card>
    </MainLayout>
  );
}
