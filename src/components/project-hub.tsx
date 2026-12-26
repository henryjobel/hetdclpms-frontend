"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ProjectOverview from "@/components/project-overview";
import FlatDetailModal from "@/components/flat-detail-modal";
import MaterialChoices, { matCost, matCustomer, matItem, matChoice, matNote, matStatus, matUnitNo } from "@/components/material-choices";
import { realEstateApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import {
  AlertTriangle, Building2, CheckCircle2, HandCoins, Loader2, Phone, Plus,
  RefreshCw, Sparkles, Users, Wallet, X, TrendingUp, CalendarClock,
} from "lucide-react";
/* eslint-disable @typescript-eslint/no-explicit-any */

// Project hub: Overview / Flats / Customers / Installments / Materials for one
// project, fed by GET /api/real-estate/project-hub/:projectId. Defensive:
// every field is optional, totals are derived client-side when missing, and if
// the hub endpoint is not deployed yet we fall back to the units list.
export const HUB_TABS = ["Overview", "Flats", "Customers", "Installments", "Materials"];
const inp = "w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/60 focus:border-amber-400 bg-white shadow-sm placeholder:text-gray-400";
const lbl = "block text-[11px] font-bold uppercase tracking-wide text-gray-500 mb-1.5";
const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const fmtDate = (d: any) => (d ? new Date(d).toLocaleDateString("en-GB") : "—");
const errMsg = (e: any, f: string) => e?.response?.data?.error || e?.response?.data?.message || f;

const buyerName = (u: any) => u?.buyer?.name || u?.buyer?.customerName || (typeof u?.buyer === "string" ? u.buyer : "") || u?.sale?.customerName || u?.customerName || "";
const buyerPhone = (u: any) => u?.buyer?.phone || u?.buyer?.customerPhone || u?.sale?.customerPhone || u?.customerPhone || "";
const saleOf = (u: any) => u?.sale || arr(u?.sales)[0] || null;
const unitPaid = (u: any) => num(saleOf(u)?.paidAmount ?? saleOf(u)?.paid);
const unitDue = (u: any) => num(saleOf(u)?.dueAmount ?? saleOf(u)?.due);
const unitSaleAmt = (u: any) => num(saleOf(u)?.saleAmount ?? saleOf(u)?.total ?? u?.price);
const statusBadge = (s: string) =>
  s === "AVAILABLE" ? "bg-green-50 text-green-700" : s === "BOOKED" ? "bg-amber-50 text-amber-700"
  : s === "HANDED_OVER" ? "bg-purple-50 text-purple-700" : s === "HOLD" ? "bg-gray-100 text-gray-600" : "bg-blue-50 text-blue-700";

// Flatten installments whether backend sends schedule rows or plans w/ schedule[].
function flattenInstallments(raw: any, units: any[]): any[] {
  const unitById = new Map(units.map((u) => [u.id, u]));
  const out: any[] = [];
  for (const row of arr(raw)) {
    const sched = arr(row?.schedule);
    if (sched.length) {
      for (const r of sched) out.push({
        ...r, saleId: r.saleId || row.saleId, unitId: r.unitId || row.unitId,
        unitNo: r.unitNo || row.unitNo || row.unit || unitById.get(r.unitId || row.unitId)?.unitNo || "",
        customerName: r.customerName || row.customerName || row.client || "",
        customerPhone: r.customerPhone || row.customerPhone || row.clientPhone || "",
      });
    } else if (row) out.push({
      ...row, unitNo: row.unitNo || row.flat || row.unit || unitById.get(row.unitId)?.unitNo || "",
      customerName: row.customerName || row.buyer || row.client || "",
      customerPhone: row.customerPhone || row.phone || row.clientPhone || "",
    });
  }
  return out.map((r) => {
    const amount = num(r.amount), paid = num(r.paidAmount ?? r.paid);
    const remaining = r.remaining != null ? num(r.remaining) : Math.max(amount - paid, 0);
    const due = r.dueDate ? new Date(r.dueDate) : null;
    const overdue = r.overdue === true || (remaining > 0 && due != null && due < new Date() && String(r.status || "").toLowerCase() !== "paid");
    return { ...r, amount, paidAmount: paid, remaining, overdue,
      daysOverdue: r.daysOverdue ?? (overdue && due ? Math.floor((Date.now() - +due) / 86400000) : 0) };
  }).sort((a, b) => +new Date(a.dueDate || 0) - +new Date(b.dueDate || 0));
}

function deriveCustomers(units: any[], materials: any[]): any[] {
  const map = new Map<string, any>();
  for (const u of units) {
    const name = buyerName(u); if (!name) continue;
    const key = `${name.toLowerCase()}|${buyerPhone(u)}`;
    const c = map.get(key) || { name, phone: buyerPhone(u), units: [], sales: [], paid: 0, due: 0, materialChoices: [] };
    c.units.push(u); if (saleOf(u)) c.sales.push(saleOf(u));
    c.paid += unitPaid(u); c.due += unitDue(u);
    map.set(key, c);
  }
  for (const m of materials) {
    const c = [...map.values()].find((x) => x.name.toLowerCase() === matCustomer(m).toLowerCase());
    if (c) c.materialChoices.push(m);
  }
  return [...map.values()];
}

export default function ProjectHub({ projectId, section }: { projectId: string; section: string }) {
  const router = useRouter();
  const [hub, setHub] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [hubError, setHubError] = useState("");
  const [busy, setBusy] = useState(false);
  const [flatSearch, setFlatSearch] = useState("");
  const [flatStatus, setFlatStatus] = useState("");
  const [custSearch, setCustSearch] = useState("");
  const [kistiFilter, setKistiFilter] = useState("all");
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [selectedFlat, setSelectedFlat] = useState<string | null>(null);
  const [showFlatForm, setShowFlatForm] = useState(false);
  const emptyFlat = { unitNo: "", type: "FLAT", floor: "", size: "", sizeUnit: "SFT", facing: "", price: "", status: "AVAILABLE", description: "" };
  const [flatForm, setFlatForm] = useState<any>(emptyFlat);

  const load = useCallback(async () => {
    try {
      const r = await realEstateApi.getProjectHub(projectId);
      setHub(r.data?.data ?? r.data ?? {});
      setHubError("");
    } catch (e: any) {
      // Hub endpoint not live yet → still show flats from the units endpoint.
      try {
        const r = await realEstateApi.getUnits({ projectId });
        const units = arr(r.data?.data ?? r.data).map((u: any) => ({
          ...u, sale: arr(u.sales)[0] || null,
          buyer: arr(u.sales)[0] || arr(u.bookings)[0] || null,
        }));
        setHub({ units });
        setHubError("Project hub data has not loaded yet (customers, installments, and materials will appear once the backend is deployed). Showing the flats list.");
      } catch { setHub({}); setHubError(errMsg(e, "Could not load the project hub")); }
    } finally { setLoading(false); }
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  const units: any[] = useMemo(() => arr(hub?.units ?? hub?.flats), [hub]);
  const materials: any[] = useMemo(() => arr(hub?.materialChoices ?? hub?.materials), [hub]);
  const installments = useMemo(() => flattenInstallments(hub?.installments, units), [hub, units]);
  const customers: any[] = useMemo(() => {
    const raw = arr(hub?.customers);
    return raw.length ? raw : deriveCustomers(units, materials);
  }, [hub, units, materials]);

  const totals = useMemo(() => {
    const t = hub?.totals || {};
    const by = (s: string) => units.filter((u) => String(u.status || "").toUpperCase() === s).length;
    const overdueRows = installments.filter((r) => r.overdue);
    return {
      flats: num(t.totalFlats ?? t.flats ?? t.totalUnits ?? t.units) || units.length,
      available: units.length ? by("AVAILABLE") : num(t.available),
      booked: units.length ? by("BOOKED") : num(t.booked),
      sold: units.length ? by("SOLD") : num(t.sold),
      handedOver: units.length ? by("HANDED_OVER") : num(t.handedOver ?? t.handed_over),
      customers: num(t.customers ?? t.totalCustomers) || customers.length,
      salesValue: num(t.sellValue ?? t.salesValue ?? t.totalSales ?? t.saleAmount) || units.reduce((a, u) => a + (saleOf(u) ? unitSaleAmt(u) : 0), 0),
      paid: num(t.paid ?? t.totalPaid ?? t.collected) || units.reduce((a, u) => a + unitPaid(u), 0),
      due: num(t.due ?? t.totalDue) || units.reduce((a, u) => a + unitDue(u), 0),
      overdueCount: num(t.overdueCount) || overdueRows.length,
      overdueAmount: num(t.overdueAmount) || overdueRows.reduce((a, r) => a + r.remaining, 0),
      materials: num(t.materialChoices ?? t.materials) || materials.length,
      materialsPending: materials.filter((m) => matStatus(m) === "requested").length,
    };
  }, [hub, units, customers, installments, materials]);

  async function seedDemo() {
    if (!(await confirmAction("Load demo data? This will create 8 demo flats with customers, installments, and material choices.", "Load Demo", { confirmLabel: "Load Demo" }))) return;
    setBusy(true);
    try {
      const r = await realEstateApi.seedDemo(projectId);
      showToast(r.data?.message || "Demo data loaded", "success");
      const pid = r.data?.data?.projectId || r.data?.data?.project?.id || r.data?.projectId;
      if (pid && pid !== projectId) { router.push(`/projects/${pid}`); return; }
      await load();
    } catch (e: any) { showToast(errMsg(e, "Could not load the demo. Please check that the backend seed-demo endpoint is deployed"), "error"); }
    finally { setBusy(false); }
  }

  async function submitFlat(e: React.FormEvent) {
    e.preventDefault();
    const price = parseFloat(flatForm.price);
    if (!flatForm.unitNo.trim()) { showToast("Please enter the flat / unit number", "error"); return; }
    if (units.some((u) => String(u.unitNo || "").toLowerCase() === flatForm.unitNo.trim().toLowerCase())) {
      showToast(`Flat ${flatForm.unitNo.trim()} already exists in this project`, "error"); return;
    }
    if (!Number.isFinite(price) || price < 0) { showToast("Please enter a valid price (0 or more)", "error"); return; }
    setBusy(true);
    try {
      await realEstateApi.createUnit({
        projectId, unitNo: flatForm.unitNo.trim(), type: flatForm.type, status: flatForm.status,
        floor: flatForm.floor || undefined, facing: flatForm.facing || undefined,
        size: flatForm.size ? parseFloat(flatForm.size) : undefined, sizeUnit: flatForm.sizeUnit || undefined,
        price, description: flatForm.description || undefined,
      });
      showToast("Flat added", "success");
      setFlatForm(emptyFlat); setShowFlatForm(false);
      await load();
    } catch (err: any) { showToast(errMsg(err, "Could not add the flat"), "error"); }
    finally { setBusy(false); }
  }

  async function collectKisti(row: any) {
    const saleId = row.saleId || saleOf(units.find((u) => u.id === row.unitId) || {})?.id;
    if (!saleId || !(row.remaining > 0)) { showToast("Sale not found for this installment — please collect from the flat details", "error"); return; }
    if (!(await confirmAction(`Collect ${formatCurrency(row.remaining)}?`, "Collect Installment", { confirmLabel: "Collect" }))) return;
    setBusy(true);
    try { await realEstateApi.collectSale(saleId, { amount: row.remaining }); showToast("Collection recorded", "success"); await load(); }
    catch (err: any) { showToast(errMsg(err, "Could not collect the payment"), "error"); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>;

  const demoBtn = (
    <button disabled={busy} onClick={seedDemo}
      className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-md shadow-purple-600/20 transition">
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} Load Demo (8 Flats)
    </button>
  );
  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
      <p className="text-sm text-gray-500">{hub?.project?.name ? `${hub.project.name} · ` : ""}{totals.flats} flats · {totals.customers} customers</p>
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => load()} className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold rounded-xl shadow-sm transition">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
        {demoBtn}
      </div>
    </div>
  );
  const banner = hubError ? (
    <div className="flex gap-2 items-start bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3 mb-4">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /><span>{hubError}</span>
    </div>
  ) : null;

  // ── Overview ──────────────────────────────────────────────────────────
  if (section === "Overview") {
    const cards = [
      { label: "Total Flats", value: totals.flats, sub: `${totals.available} available`, icon: Building2, grad: "from-amber-400 to-orange-500", bar: "bg-amber-400", pct: totals.flats ? (totals.available/totals.flats)*100 : 0 },
      { label: "Booked / Sold", value: `${totals.booked} / ${totals.sold}`, sub: `${totals.handedOver} handed over`, icon: CheckCircle2, grad: "from-blue-500 to-indigo-600", bar: "bg-blue-500", pct: totals.flats ? ((totals.booked+totals.sold)/totals.flats)*100 : 0 },
      { label: "Customers", value: totals.customers, sub: `${totals.materials} material choices (${totals.materialsPending} pending)`, icon: Users, grad: "from-violet-500 to-purple-600", bar: "bg-violet-500", pct: totals.materials ? ((totals.materials-totals.materialsPending)/totals.materials)*100 : 100 },
      { label: "Sales Value", value: formatCurrency(totals.salesValue), sub: `Paid ${formatCurrency(totals.paid)}`, icon: Wallet, grad: "from-emerald-400 to-teal-600", bar: "bg-emerald-500", pct: totals.salesValue ? (totals.paid/totals.salesValue)*100 : 0 },
      { label: "Total Due", value: formatCurrency(totals.due), sub: totals.overdueCount ? `${totals.overdueCount} installments overdue · ${formatCurrency(totals.overdueAmount)}` : "No overdue installments", icon: HandCoins, grad: "from-rose-500 to-red-600", bar: "bg-rose-500", pct: totals.salesValue ? (totals.due/totals.salesValue)*100 : 0 },
    ];
    const overdue = installments.filter((r) => r.overdue).slice(0, 8);
    const upcoming = installments.filter((r) => !r.overdue && r.remaining > 0).slice(0, 8);
    const collectPct = totals.salesValue ? Math.min(100, Math.round((totals.paid/totals.salesValue)*100)) : 0;
    const seg = (n:number)=> totals.flats ? `${(n/totals.flats)*100}%` : "0%";
    return (
      <div className="space-y-5">
        {header}{banner}
        <FlatDetailModal unitId={selectedFlat} onClose={() => setSelectedFlat(null)} />
        {/* HERO SUMMARY */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-[#16294d] to-indigo-900 text-white shadow-[0_20px_50px_-12px_rgba(15,23,42,0.45)]">
          <div className="absolute -top-24 -right-16 w-72 h-72 rounded-full bg-amber-400/20 blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 w-80 h-80 rounded-full bg-blue-500/20 blur-3xl" />
          <div className="relative p-6 lg:p-8 grid lg:grid-cols-[1.4fr_1fr] gap-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">Project Overview</p>
              <h2 className="text-2xl lg:text-3xl font-extrabold tracking-tight mt-2">{hub?.project?.name || "Project"}</h2>
              <p className="text-sm text-slate-300 mt-1">{totals.flats} flats · {totals.customers} customers · {totals.sold} sold · {totals.booked} booked · {totals.available} available</p>
              <div className="mt-6">
                <div className="flex justify-between text-xs font-semibold"><span className="text-slate-300">Flat status</span><span>{totals.sold+totals.booked}/{totals.flats} taken</span></div>
                <div className="mt-2 h-3 rounded-full bg-white/10 overflow-hidden flex">
                  <div className="bg-blue-400 h-full" style={{width:seg(totals.sold)}} />
                  <div className="bg-amber-400 h-full" style={{width:seg(totals.booked)}} />
                  <div className="bg-emerald-400 h-full" style={{width:seg(totals.available)}} />
                </div>
                <div className="flex gap-4 mt-2 text-[11px] text-slate-300"><span>● Sold {totals.sold}</span><span>● Booked {totals.booked}</span><span>● Available {totals.available}</span></div>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-6">
                {[["Sales Value",formatCurrency(totals.salesValue)],["Collected",formatCurrency(totals.paid)],["Total Due",formatCurrency(totals.due)]].map(([l,v])=>(
                  <div key={l} className="rounded-2xl bg-white/[0.07] border border-white/10 backdrop-blur px-4 py-3"><p className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">{l}</p><p className="font-extrabold tabular-nums mt-1 text-sm lg:text-base">{v}</p></div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-center">
              <div className="relative w-44 h-44">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90"><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="11"/><circle cx="60" cy="60" r="52" fill="none" stroke="url(#g1)" strokeWidth="11" strokeLinecap="round" strokeDasharray={`${collectPct*3.267} 326.7`}/><defs><linearGradient id="g1"><stop offset="0%" stopColor="#f59e0b"/><stop offset="100%" stopColor="#34d399"/></linearGradient></defs></svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-4xl font-extrabold">{collectPct}%</span><span className="text-[11px] uppercase tracking-widest text-slate-300 font-bold mt-1">Collected</span><span className="text-xs text-slate-400 mt-1">{formatCurrency(totals.paid)}</span></div>
              </div>
            </div>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {cards.map((c) => (
            <div key={c.label} className="group relative overflow-hidden rounded-3xl bg-white border border-slate-200/80 p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] hover:shadow-[0_18px_40px_rgba(15,23,42,0.12)] hover:-translate-y-1 transition-all duration-300">
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${c.grad}`} />
              <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${c.grad} text-white shadow-lg flex items-center justify-center mb-4 group-hover:scale-110 transition`}><c.icon className="w-5 h-5" /></div>
              <p className="text-[22px] leading-tight font-extrabold tracking-tight text-slate-900 tabular-nums">{c.value}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mt-1">{c.label}</p>
              <p className="text-[11px] text-slate-400 mt-1 min-h-4">{c.sub}</p>
              <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full rounded-full ${c.bar}`} style={{width:`${Math.min(100,Math.max(0,c.pct))}%`}}/></div>
            </div>
          ))}
        </div>
        {units.length === 0 && (
          <Card><CardContent className="py-8 text-center">
            <p className="text-sm text-gray-500 mb-3">This project has no flats yet. Start with the demo, or add a flat from the Flats tab.</p>
            <div className="flex justify-center">{demoBtn}</div>
          </CardContent></Card>
        )}
        {(overdue.length > 0 || upcoming.length > 0) && (
          <div className="grid lg:grid-cols-2 gap-5">
            {[{ title: "Overdue Installments", rows: overdue, red: true, icon: AlertTriangle }, { title: "Upcoming Installments", rows: upcoming, red: false, icon: CalendarClock }].map((g) => (
              <div key={g.title} className="overflow-hidden rounded-3xl bg-white border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.06)]">
                <div className={`flex items-center justify-between px-6 py-4 bg-gradient-to-r ${g.red?"from-rose-600 to-red-500":"from-slate-800 to-indigo-700"} text-white`}>
                  <div className="flex items-center gap-2.5 font-bold"><g.icon className="w-5 h-5"/><span>{g.title}</span></div>
                  <span className="text-xs font-bold bg-white/20 rounded-full px-2.5 py-1">{g.rows.length} shown</span>
                </div>
                <div>
                  {g.rows.length ? g.rows.map((r: any, i: number) => (
                    <div key={r.id || i} className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-100 last:border-0 hover:bg-amber-50/60 transition">
                      <div className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-extrabold text-sm ${g.red?"bg-rose-100 text-rose-700":"bg-indigo-100 text-indigo-700"}`}>{(r.customerName||"?").charAt(0)}</div>
                      <div className="flex-1 min-w-0">
                        {r.unitId ? <button onClick={() => setSelectedFlat(r.unitId)} className="font-bold text-slate-800 hover:text-amber-600">{r.unitNo ? `Flat ${r.unitNo}` : "Flat detail"}</button> : <span className="font-bold">{r.unitNo ? `Flat ${r.unitNo}` : "—"}</span>}
                        <span className="text-slate-500 text-sm"> · {r.customerName || "—"}</span>
                        <p className="text-xs text-slate-400 mt-0.5">Due {fmtDate(r.dueDate)}{r.customerPhone?` · ${r.customerPhone}`:""}{r.daysOverdue ? <span className="text-rose-600 font-bold"> · {r.daysOverdue}d overdue</span> : ""}</p>
                      </div>
                      <span className={`font-extrabold tabular-nums whitespace-nowrap rounded-full px-3 py-1 text-sm ${g.red?"bg-rose-50 text-rose-700":"bg-slate-100 text-slate-800"}`}>{formatCurrency(r.remaining)}</span>
                    </div>
                  )) : <p className="p-5 text-sm text-gray-500">Nothing here yet.</p>}
                </div>
              </div>
            ))}
          </div>
        )}
        {/* Existing Team & Flats content stays accessible inside Overview */}
        <ProjectOverview projectId={projectId} />
      </div>
    );
  }

  // ── Flats ─────────────────────────────────────────────────────────────
  if (section === "Flats") {
    const rows = units.filter((u) => {
      if (flatStatus && String(u.status || "").toUpperCase() !== flatStatus) return false;
      if (!flatSearch) return true;
      const q = flatSearch.toLowerCase();
      return [u.unitNo, u.floor, u.type, buyerName(u), buyerPhone(u)].some((v) => String(v || "").toLowerCase().includes(q));
    });
    return (
      <div className="space-y-4">
        {header}{banner}
        <FlatDetailModal unitId={selectedFlat} onClose={() => setSelectedFlat(null)} />
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Flats ({rows.length}) <span className="text-xs font-normal text-gray-400">— click a flat for full details</span></CardTitle>
              <button onClick={() => setShowFlatForm(!showFlatForm)} className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-md shadow-amber-500/25 transition">
                <Plus className="w-3.5 h-3.5" /> Add Flat
              </button>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <input value={flatSearch} onChange={(e) => setFlatSearch(e.target.value)} placeholder="Search flat / buyer / phone…" className={`${inp} max-w-xs`} />
              <select value={flatStatus} onChange={(e) => setFlatStatus(e.target.value)} className={`${inp} max-w-[190px]`}>
                <option value="">All Status</option>
                {["AVAILABLE", "BOOKED", "SOLD", "HANDED_OVER", "HOLD"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
              </select>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {showFlatForm && (
              <form onSubmit={submitFlat} className="m-4 p-5 border border-amber-200/80 bg-gradient-to-br from-amber-50/80 to-white rounded-2xl shadow-sm">
                <p className="text-sm font-bold text-gray-800 mb-3">New Flat</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div><label className={lbl}>Flat / Unit No *</label>
                    <input required value={flatForm.unitNo} onChange={(e) => setFlatForm({ ...flatForm, unitNo: e.target.value })} className={inp} placeholder="e.g. 5A" /></div>
                  <div><label className={lbl}>Type</label>
                    <select value={flatForm.type} onChange={(e) => setFlatForm({ ...flatForm, type: e.target.value })} className={inp}>
                      {["FLAT", "PLOT", "SHOP", "OFFICE", "DUPLEX"].map((t) => <option key={t} value={t}>{t}</option>)}
                    </select></div>
                  <div><label className={lbl}>Floor</label>
                    <input value={flatForm.floor} onChange={(e) => setFlatForm({ ...flatForm, floor: e.target.value })} className={inp} placeholder="e.g. 5" /></div>
                  <div><label className={lbl}>Facing</label>
                    <input value={flatForm.facing} onChange={(e) => setFlatForm({ ...flatForm, facing: e.target.value })} className={inp} placeholder="South / North…" /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className={lbl}>Size</label>
                      <input type="number" min="0" step="any" value={flatForm.size} onChange={(e) => setFlatForm({ ...flatForm, size: e.target.value })} className={inp} placeholder="1450" /></div>
                    <div><label className={lbl}>Size Unit</label>
                      <input value={flatForm.sizeUnit} onChange={(e) => setFlatForm({ ...flatForm, sizeUnit: e.target.value })} className={inp} /></div>
                  </div>
                  <div><label className={lbl}>Price (৳) *</label>
                    <input required type="number" min="0" step="any" value={flatForm.price} onChange={(e) => setFlatForm({ ...flatForm, price: e.target.value })} className={inp} placeholder="8500000" /></div>
                  <div><label className={lbl}>Status</label>
                    <select value={flatForm.status} onChange={(e) => setFlatForm({ ...flatForm, status: e.target.value })} className={inp}>
                      {["AVAILABLE", "BOOKED", "SOLD", "HANDED_OVER", "HOLD"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                    </select></div>
                  <div><label className={lbl}>Description</label>
                    <input value={flatForm.description} onChange={(e) => setFlatForm({ ...flatForm, description: e.target.value })} className={inp} placeholder="3 bed, 2 bath…" /></div>
                </div>
                <div className="flex gap-2 mt-4">
                  <button disabled={busy} className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-sm font-bold rounded-lg">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />} Save Flat
                  </button>
                  <button type="button" onClick={() => setShowFlatForm(false)} className="px-4 py-2 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-lg">Cancel</button>
                </div>
              </form>
            )}
            {rows.length ? (
              <table className="w-full text-sm min-w-[820px]">
                <thead><tr className="text-left text-gray-500 border-b bg-gray-50">
                  <th className="p-3">Flat</th><th className="p-3">Floor / Size</th><th className="p-3">Status</th>
                  <th className="p-3">Buyer</th><th className="p-3">Price</th><th className="p-3">Paid</th><th className="p-3">Due</th></tr></thead>
                <tbody>{rows.map((u: any) => (
                  <tr key={u.id} onClick={() => setSelectedFlat(u.id)} className="border-b hover:bg-amber-50/60 cursor-pointer" title="Click for full details (buyer, down payment, installments, paid/due)">
                    <td className="p-3 font-bold text-amber-700">{u.unitNo}<span className="block text-xs font-normal text-gray-400">{u.type || "FLAT"}{u.facing ? ` · ${u.facing}` : ""}</span></td>
                    <td className="p-3">{u.floor ? `Floor ${u.floor}` : "—"}{u.size ? <span className="block text-xs text-gray-400">{u.size} {u.sizeUnit || ""}</span> : null}</td>
                    <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusBadge(String(u.effectiveStatus || u.status || "").toUpperCase())}`}>{String(u.effectiveStatus || u.status || "—").replace("_", " ")}</span></td>
                    <td className="p-3">{buyerName(u) || <span className="text-gray-400">—</span>}
                      {buyerPhone(u) && <span className="block text-xs text-gray-400">{buyerPhone(u)}</span>}</td>
                    <td className="p-3">List {formatCurrency(num(u.listPrice ?? u.price))}{(u.salePrice != null || saleOf(u)) && num(u.salePrice ?? unitSaleAmt(u)) !== num(u.listPrice ?? u.price) ? <span className="block text-xs font-semibold text-gray-700">Sale {formatCurrency(num(u.salePrice ?? unitSaleAmt(u)))}</span> : null}</td>
                    <td className="p-3 text-green-700">{saleOf(u) ? formatCurrency(unitPaid(u)) : "—"}</td>
                    <td className="p-3 font-semibold text-red-600">{saleOf(u) ? formatCurrency(unitDue(u)) : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            ) : (
              <div className="p-8 text-center">
                <p className="text-sm text-gray-500 mb-3">No flats found. Add one with Add Flat above, or load the demo.</p>
                <div className="flex justify-center">{demoBtn}</div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Customers ─────────────────────────────────────────────────────────
  if (section === "Customers") {
    const custUnits = (c: any): any[] => arr(c.units).map((u: any) =>
      typeof u === "string" ? (units.find((x) => x.id === u || x.unitNo === u) || { unitNo: u }) : u);
    const custPaid = (c: any) => num(c.paid ?? c.paidAmount) || custUnits(c).reduce((a, u) => a + unitPaid(u), 0);
    const custDue = (c: any) => num(c.due ?? c.dueAmount) || custUnits(c).reduce((a, u) => a + unitDue(u), 0);
    const nextKisti = (c: any) => {
      const nk = c.nextKisti || c.nextDue || c.nextInstallment;
      if (nk && typeof nk === "object") return { date: nk.dueDate || nk.date, amount: num(nk.amount ?? nk.remaining) };
      if (typeof nk === "string") return { date: nk, amount: num(c.nextKistiAmount ?? c.nextDueAmount) };
      const mine = installments.filter((r) => r.remaining > 0 &&
        ((c.phone && r.customerPhone === c.phone) || r.customerName?.toLowerCase() === String(c.name || "").toLowerCase()));
      return mine[0] ? { date: mine[0].dueDate, amount: mine[0].remaining } : null;
    };
    const overdueOf = (c: any) => {
      if (typeof c.overdue === "number") return c.overdue;
      if (c.overdue === true) return num(c.overdueAmount) || 1;
      return installments.filter((r) => r.overdue &&
        ((c.phone && r.customerPhone === c.phone) || r.customerName?.toLowerCase() === String(c.name || "").toLowerCase()))
        .reduce((a, r) => a + r.remaining, 0);
    };
    const rows = customers.filter((c) => !custSearch ||
      [c.name, c.phone].some((v) => String(v || "").toLowerCase().includes(custSearch.toLowerCase())));
    const sel = selectedCustomer;
    return (
      <div className="space-y-4">
        {header}{banner}
        <FlatDetailModal unitId={selectedFlat} onClose={() => setSelectedFlat(null)} />
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Customers ({rows.length})</CardTitle>
              <input value={custSearch} onChange={(e) => setCustSearch(e.target.value)} placeholder="Search name / phone…" className={`${inp} max-w-xs`} />
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {rows.length ? (
              <table className="w-full text-sm min-w-[820px]">
                <thead><tr className="text-left text-gray-500 border-b bg-gray-50">
                  <th className="p-3">Customer</th><th className="p-3">Flats</th><th className="p-3">Paid</th>
                  <th className="p-3">Due</th><th className="p-3">Next Installment</th><th className="p-3">Overdue</th><th className="p-3">Materials</th></tr></thead>
                <tbody>{rows.map((c: any, i: number) => {
                  const nk = nextKisti(c), od = overdueOf(c);
                  return (
                    <tr key={c.id || `${c.name}-${c.phone}-${i}`} onClick={() => setSelectedCustomer(c)} className="border-b hover:bg-amber-50/60 cursor-pointer" title="View customer details">
                      <td className="p-3 font-bold text-amber-700">{c.name || "—"}
                        {c.phone && <span className="block text-xs font-normal text-gray-400">{c.phone}</span>}</td>
                      <td className="p-3">{custUnits(c).map((u: any) => u.unitNo).filter(Boolean).join(", ") || (typeof c.units === "number" ? c.units : "—")}</td>
                      <td className="p-3 text-green-700">{formatCurrency(custPaid(c))}</td>
                      <td className="p-3 font-semibold text-red-600">{formatCurrency(custDue(c))}</td>
                      <td className="p-3">{nk ? `${fmtDate(nk.date)}${nk.amount ? ` (${formatCurrency(nk.amount)})` : ""}` : "—"}</td>
                      <td className="p-3">{od > 0 ? <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-700">{formatCurrency(od)}</span> : "—"}</td>
                      <td className="p-3">{arr(c.materialChoices).length || materials.filter((m) => matCustomer(m).toLowerCase() === String(c.name || "").toLowerCase()).length || "—"}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            ) : <p className="p-6 text-sm text-gray-500">No customers yet. Customers will appear here automatically after a flat booking or sale.</p>}
          </CardContent>
        </Card>

        {sel && (
          <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 py-8 overflow-y-auto" onClick={() => setSelectedCustomer(null)}>
            <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between border-b border-gray-100 px-6 py-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{sel.name || "Customer"}</h3>
                  {sel.phone && <a href={`tel:${sel.phone}`} className="inline-flex items-center gap-1 text-sm text-amber-600 hover:underline"><Phone className="w-3.5 h-3.5" /> {sel.phone}</a>}
                  {(sel.address || sel.customerAddress) && <p className="text-sm text-gray-500">{sel.address || sel.customerAddress}</p>}
                </div>
                <button onClick={() => setSelectedCustomer(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
              </div>
              <div className="px-6 py-4 space-y-5 text-sm">
                <div className="grid grid-cols-3 gap-3">
                  {[{ l: "Paid", v: formatCurrency(custPaid(sel)), t: "text-green-700" },
                    { l: "Due", v: formatCurrency(custDue(sel)), t: "text-red-600" },
                    { l: "Overdue", v: overdueOf(sel) > 0 ? formatCurrency(overdueOf(sel)) : "—", t: "text-red-600" }].map((x) => (
                    <div key={x.l} className="bg-gray-50 rounded-xl px-4 py-3">
                      <p className={`text-base font-bold ${x.t}`}>{x.v}</p><p className="text-xs text-gray-500">{x.l}</p>
                    </div>
                  ))}
                </div>
                {nextKisti(sel) && <p>Next Installment: <b>{fmtDate(nextKisti(sel)!.date)}</b>{nextKisti(sel)!.amount ? ` · ${formatCurrency(nextKisti(sel)!.amount)}` : ""}</p>}
                <div>
                  <p className="font-bold text-gray-800 mb-2">Flats & Sales</p>
                  {custUnits(sel).length ? custUnits(sel).map((u: any, i: number) => (
                    <div key={u.id || i} className="flex items-center justify-between border border-gray-100 rounded-xl px-4 py-2.5 mb-2">
                      <div>
                        {u.id ? <button onClick={() => setSelectedFlat(u.id)} className="font-bold text-amber-600 hover:underline">Flat {u.unitNo}</button> : <b>Flat {u.unitNo || "—"}</b>}
                        <span className="text-gray-500"> · {String(u.status || "").replace("_", " ")}{u.floor ? ` · Floor ${u.floor}` : ""}{u.size ? ` · ${u.size} ${u.sizeUnit || ""}` : ""}</span>
                        {saleOf(u) && <p className="text-xs text-gray-400">Sale {formatCurrency(unitSaleAmt(u))} · Paid {formatCurrency(unitPaid(u))} · Due {formatCurrency(unitDue(u))}</p>}
                      </div>
                      {u.id && <button onClick={() => setSelectedFlat(u.id)} className="text-xs font-bold text-amber-600 hover:underline">Popup Detail →</button>}
                    </div>
                  )) : <p className="text-gray-500">No flat information.</p>}
                  {arr(sel.sales).filter((s: any) => s && typeof s === "object").map((s: any, i: number) => (
                    <p key={s.id || i} className="text-xs text-gray-500">
                      Sale{s.saleDate ? ` ${fmtDate(s.saleDate)}` : ""}: {formatCurrency(num(s.saleAmount ?? s.total))}
                      {s.downPayment != null ? ` · Down ${formatCurrency(num(s.downPayment))}` : ""}
                      {` · Paid ${formatCurrency(num(s.paidAmount ?? s.paid))} · Due ${formatCurrency(num(s.dueAmount ?? s.due))}`}
                    </p>
                  ))}
                </div>
                <div>
                  <p className="font-bold text-gray-800 mb-2">Installment Schedule</p>
                  {(() => {
                    const mine = installments.filter((r) =>
                      (sel.phone && r.customerPhone === sel.phone) ||
                      r.customerName?.toLowerCase() === String(sel.name || "").toLowerCase() ||
                      custUnits(sel).some((u: any) => u.id && u.id === r.unitId));
                    return mine.length ? (
                      <div className="max-h-56 overflow-y-auto border border-gray-100 rounded-xl">
                        {mine.map((r: any, i: number) => (
                          <div key={r.id || i} className={`flex justify-between px-4 py-2 border-b text-sm ${r.overdue ? "bg-red-50 text-red-700" : ""}`}>
                            <span>{r.unitNo ? `Flat ${r.unitNo} · ` : ""}{fmtDate(r.dueDate)}{r.overdue ? ` (${r.daysOverdue}d overdue)` : ""}</span>
                            <span>{formatCurrency(r.paidAmount)} / {formatCurrency(r.amount)} · <b>{r.remaining > 0 ? `Due ${formatCurrency(r.remaining)}` : "Paid"}</b></span>
                          </div>
                        ))}
                      </div>
                    ) : <p className="text-gray-500">No installment schedule.</p>;
                  })()}
                </div>
                <div>
                  <p className="font-bold text-gray-800 mb-2">Material Choices</p>
                  {(() => {
                    const mine = arr(sel.materialChoices).length ? arr(sel.materialChoices)
                      : materials.filter((m) => matCustomer(m).toLowerCase() === String(sel.name || "").toLowerCase() ||
                          custUnits(sel).some((u: any) => u.id && (u.id === m.unitId || u.id === m.unit?.id)));
                    return mine.length ? mine.map((m: any, i: number) => (
                      <div key={m.id || i} className="flex justify-between border border-gray-100 rounded-xl px-4 py-2.5 mb-2">
                        <span><b className="capitalize">{m.category || "Material"}</b> · {matItem(m)}
                          {matUnitNo(m, units) ? <span className="text-gray-400"> · Flat {matUnitNo(m, units)}</span> : null}
                          {matChoice(m) ? <span className="capitalize"> — {matChoice(m)}</span> : null}
                          {matNote(m) ? <span className="block text-xs text-gray-400">{matNote(m)}</span> : null}</span>
                        <span className="text-xs font-semibold text-gray-500 capitalize">{matStatus(m)}{matCost(m) ? ` · ${formatCurrency(matCost(m))}` : ""}</span>
                      </div>
                    )) : <p className="text-gray-500">No material choices. Add them from the Materials tab.</p>;
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Installments ──────────────────────────────────────────────────────
  if (section === "Installments") {
    const rows = installments.filter((r) =>
      kistiFilter === "all" ? true : kistiFilter === "overdue" ? r.overdue
      : kistiFilter === "paid" ? r.remaining <= 0 : r.remaining > 0 && !r.overdue);
    return (
      <div className="space-y-4">
        {header}{banner}
        <FlatDetailModal unitId={selectedFlat} onClose={() => setSelectedFlat(null)} />
        <div className="grid sm:grid-cols-3 gap-4">
          {[{ l: "Total Installment Due", v: formatCurrency(installments.reduce((a, r) => a + r.remaining, 0)), t: "text-red-600" },
            { l: "Overdue", v: `${totals.overdueCount} · ${formatCurrency(totals.overdueAmount)}`, t: "text-red-600" },
            { l: "Collected (installments)", v: formatCurrency(installments.reduce((a, r) => a + r.paidAmount, 0)), t: "text-green-700" }].map((x) => (
            <Card key={x.l}><CardContent className="py-4">
              <p className={`text-xl font-bold ${x.t}`}>{x.v}</p><p className="text-xs font-semibold text-gray-600">{x.l}</p>
            </CardContent></Card>
          ))}
        </div>
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Installments ({rows.length})</CardTitle>
              <div className="flex gap-1.5">
                {[["all", "All"], ["overdue", "Overdue"], ["upcoming", "Upcoming"], ["paid", "Paid"]].map(([k, label]) => (
                  <button key={k} onClick={() => setKistiFilter(k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${kistiFilter === k ? "bg-amber-500 text-white" : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"}`}>{label}</button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {rows.length ? (
              <table className="w-full text-sm min-w-[820px]">
                <thead><tr className="text-left text-gray-500 border-b bg-gray-50">
                  <th className="p-3">Flat</th><th className="p-3">Customer</th><th className="p-3">Due Date</th>
                  <th className="p-3">Amount</th><th className="p-3">Paid</th><th className="p-3">Remaining</th>
                  <th className="p-3">Status</th><th className="p-3"></th></tr></thead>
                <tbody>{rows.map((r: any, i: number) => (
                  <tr key={r.id || i} className={`border-b ${r.overdue ? "bg-red-50 text-red-700" : "hover:bg-amber-50/40"}`}>
                    <td className="p-3 font-semibold">{r.unitId
                      ? <button onClick={() => setSelectedFlat(r.unitId)} className="text-amber-600 hover:underline">{r.unitNo ? `Flat ${r.unitNo}` : "Flat detail"}</button>
                      : (r.unitNo ? `Flat ${r.unitNo}` : "—")}</td>
                    <td className="p-3">{r.customerName || "—"}
                      {r.customerPhone && <a href={`tel:${r.customerPhone}`} className="block text-xs text-amber-600 hover:underline">{r.customerPhone}</a>}</td>
                    <td className="p-3">{fmtDate(r.dueDate)}{r.overdue ? ` (${r.daysOverdue}d overdue)` : ""}</td>
                    <td className="p-3">{formatCurrency(r.amount)}</td>
                    <td className="p-3">{formatCurrency(r.paidAmount)}</td>
                    <td className="p-3 font-semibold">{formatCurrency(r.remaining)}</td>
                    <td className="p-3 capitalize">{r.overdue ? "overdue" : r.remaining <= 0 ? "paid" : String(r.status || "due")}</td>
                    <td className="p-3">{r.remaining > 0 && (
                      <button disabled={busy} onClick={() => collectKisti(r)} className="px-2.5 py-1 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white text-xs font-bold">Collect</button>
                    )}</td>
                  </tr>
                ))}</tbody>
              </table>
            ) : <p className="p-6 text-sm text-gray-500">No installments yet. Enter an installment count at sale time and the schedule will be created automatically.</p>}
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Materials ─────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {header}{banner}
        <FlatDetailModal unitId={selectedFlat} onClose={() => setSelectedFlat(null)} />
      <MaterialChoices choices={materials} units={units} projectId={projectId} onChanged={load} />
    </div>
  );
}
