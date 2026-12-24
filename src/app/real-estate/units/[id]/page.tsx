"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { realEstateApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import { Loader2, ArrowLeft } from "lucide-react";

interface ScheduleRow { id: string; dueDate: string; amount: number; paidAmount: number; remaining: number; paidDate?: string | null; status: string; overdue: boolean; daysOverdue: number }
interface Detail {
  unitNo: string; type: string; status: string; size?: number; sizeUnit?: string; floor?: string; facing?: string; price: number;
  project: { name: string }; block?: { name: string } | null;
  sale?: { id: string; customerName: string; customerPhone?: string; customerAddress?: string } | null;
  bookings?: { customerName: string; customerPhone?: string; status: string }[];
  installment?: { schedule: ScheduleRow[] } | null;
  paymentSummary?: { total: number; downPayment: number; paid: number; due: number; nextDueDate?: string; nextDueAmount: number; lastPaymentDate?: string } | null;
}
const NEXT: Record<string, string[]> = { AVAILABLE: ["BOOKED", "HOLD"], BOOKED: ["AVAILABLE", "SOLD"], SOLD: ["HANDED_OVER"], HANDED_OVER: ["SOLD"], HOLD: ["AVAILABLE"] };
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB") : "—");

export default function FlatDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [collectAmt, setCollectAmt] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try { const r = await realEstateApi.getUnit(id); setData(r.data.data); }
    catch { showToast("Failed to load flat", "error"); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [id]);

  async function changeStatus(status: string) {
    if (!(await confirmAction(`Change status to ${status.replace("_", " ")}?${status === "AVAILABLE" ? " Active booking will be cancelled." : ""}`))) return;
    setBusy(true);
    try { await realEstateApi.updateUnitStatus(id, status); showToast("Status updated", "success"); await load(); }
    catch (e: unknown) { showToast((e as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed", "error"); }
    finally { setBusy(false); }
  }
  async function collect(amount: number) {
    if (!data?.sale || !(amount > 0)) return;
    setBusy(true);
    try { await realEstateApi.collectSale(data.sale.id, { amount }); showToast("Collection recorded", "success"); setCollectAmt(""); await load(); }
    catch (e: unknown) { showToast((e as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed", "error"); }
    finally { setBusy(false); }
  }

  if (loading) return <MainLayout title="Flat Detail"><div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div></MainLayout>;
  if (!data) return <MainLayout title="Flat Detail"><p className="p-6 text-sm text-gray-500">Flat not found.</p></MainLayout>;
  const buyer = data.sale || data.bookings?.find((b) => b.status === "ACTIVE");
  const ps = data.paymentSummary;

  return (
    <MainLayout title={`Flat ${data.unitNo}`} subtitle={`${data.project.name} · ${data.type} · ${data.status.replace("_", " ")}`}>
      <Link href="/real-estate/units" className="inline-flex items-center gap-1 text-sm text-amber-600 mb-4"><ArrowLeft className="w-4 h-4" /> Back to Units</Link>
      <div className="grid md:grid-cols-3 gap-4 mb-4">
        <Card><CardHeader><CardTitle>Flat Info</CardTitle></CardHeader><CardContent className="text-sm space-y-1">
          <p>Size: {data.size ? `${data.size} ${data.sizeUnit || ""}` : "—"}</p>
          <p>Floor: {data.floor || "—"} · Facing: {data.facing || "—"}</p>
          <p>Block: {data.block?.name || "—"}</p>
          <p>List Price: {formatCurrency(data.price)}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            {(NEXT[data.status] || []).map((s) => (
              <button key={s} disabled={busy} onClick={() => changeStatus(s)} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-medium">
                Mark {s.replace("_", " ")}
              </button>
            ))}
          </div>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Buyer</CardTitle></CardHeader><CardContent className="text-sm space-y-1">
          {buyer ? <><p className="font-medium">{buyer.customerName}</p><p>{buyer.customerPhone || "—"}</p>
          <p>{data.sale?.customerAddress || ""}</p></> : <p className="text-gray-500">No buyer yet</p>}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Payment Summary</CardTitle></CardHeader><CardContent className="text-sm space-y-1">
          {ps ? <><p>Total: {formatCurrency(ps.total)} · Down: {formatCurrency(ps.downPayment)}</p>
          <p>Paid: {formatCurrency(ps.paid)} · <span className="text-red-600 font-medium">Due: {formatCurrency(ps.due)}</span></p>
          <p>Next Kisti: {fmtDate(ps.nextDueDate)} {ps.nextDueAmount ? `(${formatCurrency(ps.nextDueAmount)})` : ""}</p>
          <p>Last Payment: {fmtDate(ps.lastPaymentDate)}</p>
          {ps.due > 0 && <div className="flex gap-2 pt-2">
            <input value={collectAmt} onChange={(e) => setCollectAmt(e.target.value)} placeholder="Collect amount" type="number"
              className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg w-36" />
            <button disabled={busy} onClick={() => collect(parseFloat(collectAmt) || 0)} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-medium">Collect</button>
          </div>}</> : <p className="text-gray-500">No sale yet</p>}
        </CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle>Installment Schedule</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {data.installment?.schedule?.length ? (
            <table className="w-full text-sm"><thead><tr className="text-left text-gray-500 border-b">
              <th className="p-3">#</th><th className="p-3">Due Date</th><th className="p-3">Amount</th><th className="p-3">Paid</th>
              <th className="p-3">Remaining</th><th className="p-3">Status</th><th className="p-3">Paid Date</th><th className="p-3"></th></tr></thead>
              <tbody>{data.installment.schedule.map((r, i) => (
                <tr key={r.id} className={`border-b ${r.overdue ? "bg-red-50 text-red-700" : ""}`}>
                  <td className="p-3">{i + 1}</td><td className="p-3">{fmtDate(r.dueDate)}{r.overdue ? ` (${r.daysOverdue}d overdue)` : ""}</td>
                  <td className="p-3">{formatCurrency(r.amount)}</td><td className="p-3">{formatCurrency(r.paidAmount)}</td>
                  <td className="p-3">{formatCurrency(r.remaining)}</td>
                  <td className="p-3 capitalize">{r.overdue ? "overdue" : r.status}</td><td className="p-3">{fmtDate(r.paidDate)}</td>
                  <td className="p-3">{r.remaining > 0 && <button disabled={busy} onClick={() => collect(r.remaining)}
                    className="px-2 py-1 rounded-lg bg-green-600 text-white text-xs">Collect</button>}</td>
                </tr>))}</tbody></table>
          ) : <p className="p-6 text-sm text-gray-500">No installment schedule. Sale-er somoy installment count dile auto schedule toiri hobe.</p>}
        </CardContent></Card>
    </MainLayout>
  );
}
