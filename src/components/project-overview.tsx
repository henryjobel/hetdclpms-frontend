"use client";
import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { directoriesApi } from "@/lib/api";
import FlatDetailModal from "@/components/flat-detail-modal";
import { formatCurrency } from "@/lib/utils";
import { Loader2, Plus, Trash2, Landmark, Building2, Tag, TrendingUp, Wallet, HandCoins, Users, Receipt } from "lucide-react";
/* eslint-disable @typescript-eslint/no-explicit-any */
const TYPES = ["CONTRACTOR", "CONSULTANT", "ENGINEER", "ACCOUNTANT", "SUPPLIER", "OTHER"];
const inp = "w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white shadow-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400/60 focus:border-amber-400";

// Everything about one project in one place: flats count/price/sell,
// who is working (contractor/consultant/engineer/accountant/supplier),
// buyer + down payment + installments, budget/payments, day-to-day account.
export default function ProjectOverview({ projectId }: { projectId: string }) {
  const [ov, setOv] = useState<any>(null);
  const [error, setError] = useState("");
  const [removeTarget, setRemoveTarget] = useState<any>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [selectedFlat, setSelectedFlat] = useState<string | null>(null);
  const [form, setForm] = useState<any>({ partyType: "CONTRACTOR", name: "", company: "", role: "", phone: "", email: "", contractValue: "", paidAmount: "" });
  const load = useCallback(async () => {
    try { const r = await directoriesApi.getProjectOverview(projectId); setOv(r.data.data); }
    catch { setError("Could not load the project overview. Please check that the backend is deployed."); }
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  async function addParty(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      const r = await directoriesApi.createParty({ ...form, projectId, contractValue: Number(form.contractValue || 0), paidAmount: Number(form.paidAmount || 0) });
      const created = r.data.data;
      if (created) setOv((prev: any) => prev ? { ...prev, parties: [...prev.parties.filter((x: any) => x.id !== created.id), created] } : prev);
      setForm((f: any) => ({ partyType: f.partyType, name: "", company: "", role: "", phone: "", email: "", contractValue: "", paidAmount: "" }));
      await load();
    } catch (err: any) { setError(err?.response?.data?.error || "Could not save"); }
  }
  function removeParty(p: any) { setRemoveError(""); setRemoveTarget(p); }
  async function confirmRemove() {
    if (!removeTarget || removing) return;
    const p = removeTarget;
    setError(""); setRemoveError(""); setRemoving(true);
    try {
      await directoriesApi.deleteParty(p.id);
      setOv((prev: any) => prev ? { ...prev, parties: prev.parties.filter((x: any) => x.id !== p.id), totals: { ...prev.totals, partyContract: Math.max(0, (prev.totals.partyContract || 0) - (p.contractValue || 0)), partyPaid: Math.max(0, (prev.totals.partyPaid || 0) - (p.paidAmount || 0)) } } : prev);
      setRemoveTarget(null);
      await load();
    } catch (err: any) {
      const msg = err?.response?.data?.error || "Could not remove";
      setRemoveError(msg); setError(msg);
    } finally { setRemoving(false); }
  }
  if (error && !ov) return <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>;
  if (!ov) return <Loader2 className="animate-spin" />;
  const finance = [
    {l:"Total Budget",v:formatCurrency(ov.totals.budget),icon:Landmark,grad:"from-slate-700 to-slate-900",pct:100,sub:"Project budget"},
    {l:"Flats Sold / Total",v:`${ov.totals.flatsSold}/${ov.totals.flatsTotal}`,icon:Building2,grad:"from-blue-500 to-indigo-600",pct:ov.totals.flatsTotal?(ov.totals.flatsSold/ov.totals.flatsTotal)*100:0,sub:"Sold progress"},
    {l:"Flat List Value",v:formatCurrency(ov.totals.listValue),icon:Tag,grad:"from-amber-400 to-orange-500",pct:100,sub:"All flats list price"},
    {l:"Sell Value",v:formatCurrency(ov.totals.sellValue),icon:TrendingUp,grad:"from-violet-500 to-purple-600",pct:ov.totals.listValue?(ov.totals.sellValue/ov.totals.listValue)*100:0,sub:"of list value"},
    {l:"Collected",v:formatCurrency(ov.totals.collected),icon:Wallet,grad:"from-emerald-400 to-teal-600",pct:ov.totals.sellValue?(ov.totals.collected/ov.totals.sellValue)*100:0,sub:"of sell value collected"},
    {l:"Due",v:formatCurrency(ov.totals.due),icon:HandCoins,grad:"from-rose-500 to-red-600",pct:ov.totals.sellValue?(ov.totals.due/ov.totals.sellValue)*100:0,sub:"remaining to collect"},
    {l:"Team Contract / Paid",v:`${formatCurrency(ov.totals.partyContract)} / ${formatCurrency(ov.totals.partyPaid)}`,icon:Users,grad:"from-cyan-500 to-blue-600",pct:ov.totals.partyContract?(ov.totals.partyPaid/ov.totals.partyContract)*100:0,sub:"team payment progress"},
    {l:"Expense",v:formatCurrency(ov.totals.expenseTotal),icon:Receipt,grad:"from-fuchsia-500 to-pink-600",pct:ov.totals.budget?(ov.totals.expenseTotal/ov.totals.budget)*100:0,sub:"of total budget"},
  ];
  const statusPill=(st:string)=> st==="AVAILABLE"?"bg-emerald-100 text-emerald-700":st==="BOOKED"?"bg-amber-100 text-amber-700":st==="HANDED_OVER"?"bg-purple-100 text-purple-700":"bg-blue-100 text-blue-700";
  const sectionHead=(title:string,sub:string)=>(
    <div className="flex items-center gap-3 px-6 pt-6 pb-4"><div className="w-1.5 h-9 rounded-full bg-gradient-to-b from-amber-400 to-orange-500"/><div><h3 className="font-extrabold text-slate-900 tracking-tight">{title}</h3><p className="text-xs text-slate-400">{sub}</p></div></div>
  );
  return (
    <div className="space-y-5">
      {error && <div className="rounded-2xl bg-red-50 border border-red-100 p-3 text-sm text-red-700">{error}</div>}
      <div>
        <div className="flex items-end justify-between mb-3 px-1"><div><h3 className="font-extrabold text-lg text-slate-900 tracking-tight">Finance Summary</h3><p className="text-xs text-slate-400">Budget, sales, collection and expense at a glance</p></div></div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {finance.map((c)=>(
            <div key={c.l} className="group relative overflow-hidden rounded-3xl bg-white border border-slate-200/80 p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] hover:shadow-[0_18px_40px_rgba(15,23,42,0.12)] hover:-translate-y-1 transition-all duration-300">
              <div className={`absolute -right-6 -top-6 w-20 h-20 rounded-full bg-gradient-to-br ${c.grad} opacity-10 group-hover:opacity-20 transition`}/>
              <div className={`relative w-11 h-11 rounded-2xl bg-gradient-to-br ${c.grad} text-white shadow-lg flex items-center justify-center mb-3`}><c.icon className="w-5 h-5"/></div>
              <p className="relative text-[11px] font-bold uppercase tracking-wider text-slate-500">{c.l}</p>
              <p className="relative text-lg font-extrabold tracking-tight text-slate-900 tabular-nums mt-1 break-words">{c.v}</p>
              <div className="relative mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full rounded-full bg-gradient-to-r ${c.grad}`} style={{width:`${Math.min(100,Math.max(0,c.pct))}%`}}/></div>
              <p className="relative text-[11px] text-slate-400 mt-1.5">{Math.round(Math.min(100,Math.max(0,c.pct)))}% · {c.sub}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl bg-white border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.06)]">
        {sectionHead("Project Team — Who Is Working","Contractor, consultant, engineer and supplier for this project")}
        <div className="px-6 pb-6">
        <div className="overflow-x-auto rounded-2xl border border-slate-100"><table className="w-full text-sm min-w-[760px]"><thead><tr className="bg-slate-900 text-left text-[11px] uppercase tracking-wider text-slate-300"><th className="px-4 py-3">Type</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Role/Company</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Contract</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Due</th><th /></tr></thead>
        <tbody>
          {ov.parties.map((p: any) => <tr key={p.id} className="border-b border-slate-100 hover:bg-amber-50/50 transition"><td className="px-4 py-3"><span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">{p.partyType}</span></td><td className="px-4 py-3"><div className="flex items-center gap-2.5"><span className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center font-extrabold text-xs">{(p.name||"?").charAt(0)}</span><span className="font-bold text-slate-800">{p.name}</span></div></td><td className="px-4 py-3 text-slate-500">{p.role || p.company || "-"}</td><td className="px-4 py-3 tabular-nums">{p.phone || "-"}</td><td className="px-4 py-3 tabular-nums font-semibold">{formatCurrency(p.contractValue)}</td><td className="px-4 py-3 tabular-nums text-emerald-600 font-semibold">{formatCurrency(p.paidAmount)}</td><td className="px-4 py-3 tabular-nums text-rose-600 font-bold">{formatCurrency(p.contractValue - p.paidAmount)}</td>
            <td className="px-4 py-3"><button onClick={() => removeParty(p)} className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50/50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 transition"><Trash2 className="h-3.5 w-3.5" /> Remove</button></td></tr>)}
          {ov.contractorAssigns.map((c: any) => <tr key={c.id} className="border-b border-slate-100 hover:bg-amber-50/50"><td className="px-4 py-3"><span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">CONTRACTOR</span></td><td className="px-4 py-3 font-bold text-slate-800">{c.contractor?.name}</td><td className="px-4 py-3 text-slate-500">{c.contractor?.specialty || "-"}</td><td className="px-4 py-3">{c.contractor?.phone || "-"}</td><td className="px-4 py-3 tabular-nums font-semibold">{formatCurrency(c.contractValue)}</td><td className="px-4 py-3 tabular-nums text-emerald-600 font-semibold">{formatCurrency(c.paid)}</td><td className="px-4 py-3 tabular-nums text-rose-600 font-bold">{formatCurrency(c.contractValue - c.paid)}</td><td /></tr>)}
          {ov.designRecords.filter((d: any) => d.consultant).map((d: any) => <tr key={d.id} className="border-b border-slate-100 hover:bg-amber-50/50"><td className="px-4 py-3"><span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">CONSULTANT</span></td><td className="px-4 py-3 font-bold text-slate-800">{d.consultant.name}</td><td className="px-4 py-3 text-slate-500">{d.consultant.company || d.consultant.consultantType}</td><td className="px-4 py-3">{d.consultant.phone || "-"}</td><td className="px-4 py-3 tabular-nums font-semibold">{formatCurrency(d.feeAmount)}</td><td className="px-4 py-3 tabular-nums text-emerald-600 font-semibold">{formatCurrency(d.paidAmount)}</td><td className="px-4 py-3 tabular-nums text-rose-600 font-bold">{formatCurrency(d.feeAmount - d.paidAmount)}</td><td /></tr>)}
          {!ov.parties.length && !ov.contractorAssigns.length && <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400">No one added yet — add someone below.</td></tr>}
        </tbody></table></div>
        <div className="mt-5 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/50 border border-amber-100 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-3">Add Team Member</p>
          <form onSubmit={addParty} className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <select className={inp} value={form.partyType} onChange={(e) => setForm({ ...form, partyType: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <input className={inp} placeholder="Name *" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={inp} placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            <input className={inp} placeholder="Role (e.g. Site Engineer)" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
            <input className={inp} placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className={inp} placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input className={inp} type="number" min="0" placeholder="Contract value" value={form.contractValue} onChange={(e) => setForm({ ...form, contractValue: e.target.value })} />
            <input className={inp} type="number" min="0" placeholder="Paid" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} />
            <button className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-amber-500/25 transition"><Plus className="h-4 w-4" /> Add to Project</button>
          </form>
        </div>
        </div>
      </div>

      <FlatDetailModal unitId={selectedFlat} onClose={() => setSelectedFlat(null)} />
      <div className="overflow-hidden rounded-3xl bg-white border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.06)]">
        {sectionHead(`Flats (${ov.totals.flatsTotal}) & Buyers`,"Price, sale, down payment and installments — click a flat row for full details")}
        <div className="px-6 pb-6"><div className="overflow-x-auto rounded-2xl border border-slate-100"><table className="w-full text-sm min-w-[980px]"><thead><tr className="bg-slate-900 text-left text-[11px] uppercase tracking-wider text-slate-300"><th className="px-4 py-3">Flat</th><th className="px-4 py-3">List Price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Sell Price</th><th className="px-4 py-3">Down Payment</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Due</th><th className="px-4 py-3">Installment</th></tr></thead>
        <tbody>{ov.flats.map((f: any) => { const sell=f.buyer?.sellPrice ?? f.salePrice ?? 0; const paid=f.buyer?.paidAmount ?? 0; const pct=sell?Math.min(100,(paid/sell)*100):0; return <tr key={f.unitId} onClick={() => setSelectedFlat(f.unitId)} title="Click for full details (buyer, down payment, installments, paid/due)" className="border-b border-slate-100 cursor-pointer hover:bg-amber-50/60 transition"><td className="px-4 py-3"><span className="inline-flex px-2.5 py-1 rounded-lg bg-slate-900 text-white font-extrabold text-xs">{f.unitNo}</span><span className="block text-[11px] text-slate-400 mt-1">{f.type}</span></td><td className="px-4 py-3 tabular-nums">{formatCurrency(f.listPrice)}</td><td className="px-4 py-3"><span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${statusPill(String(f.effectiveStatus||f.status||"").toUpperCase())}`}>{String(f.effectiveStatus || f.status || "").replace("_"," ")}</span></td>
          <td className="px-4 py-3 font-semibold text-slate-700">{f.buyer?.name || <span className="text-slate-300">—</span>}</td><td className="px-4 py-3 tabular-nums text-slate-500">{f.buyer?.phone || "-"}</td><td className="px-4 py-3 tabular-nums font-semibold">{f.buyer?.sellPrice != null ? formatCurrency(f.buyer.sellPrice) : f.salePrice != null ? formatCurrency(f.salePrice) : "-"}</td>
          <td className="px-4 py-3 tabular-nums">{f.buyer?.downPayment != null ? formatCurrency(f.buyer.downPayment) : "-"}</td>
          <td className="px-4 py-3 tabular-nums text-emerald-600 font-semibold">{f.buyer?.paidAmount != null ? <>{formatCurrency(f.buyer.paidAmount)}<span className="block mt-1.5 h-1.5 w-24 rounded-full bg-slate-100 overflow-hidden"><span className="block h-full bg-emerald-500 rounded-full" style={{width:`${pct}%`}}/></span></> : "-"}</td>
          <td className="px-4 py-3 tabular-nums text-rose-600 font-extrabold">{f.buyer?.dueAmount != null ? formatCurrency(f.buyer.dueAmount) : "-"}</td>
          <td className="px-4 py-3 tabular-nums">{f.buyer?.installmentCount ? (f.buyer.installmentAmount ? `${f.buyer.installmentCount} x ${formatCurrency(f.buyer.installmentAmount)}` : `${f.buyer.installmentCount} milestones`) : f.installment ? `${f.installment.schedule.length} installments` : "-"}</td></tr>; })}
          {!ov.flats.length && <tr><td colSpan={10} className="px-4 py-6 text-center text-slate-400">No flats/units in this project yet — add one from Real Estate Units.</td></tr>}</tbody></table></div></div>
      </div>

      <div className="overflow-hidden rounded-3xl bg-white border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.06)]">
        {sectionHead("Day-to-Day Account","Daily money in and out for this project")}
        <div className="px-6 pb-6"><div className="overflow-x-auto rounded-2xl border border-slate-100 max-h-[520px] overflow-y-auto"><table className="w-full text-sm min-w-[820px]"><thead className="sticky top-0"><tr className="bg-slate-900 text-left text-[11px] uppercase tracking-wider text-slate-300"><th className="px-4 py-3">Date</th><th className="px-4 py-3">In/Out</th><th className="px-4 py-3">Source</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th></tr></thead>
        <tbody>{ov.dayBook.slice(0, 100).map((d: any, i: number) => <tr key={i} className="border-b border-slate-100 hover:bg-slate-50 transition"><td className="px-4 py-3 tabular-nums text-slate-500">{new Date(d.date).toLocaleDateString()}</td>
          <td className="px-4 py-3"><span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${d.kind==="IN"?"bg-emerald-100 text-emerald-700":"bg-rose-100 text-rose-700"}`}>{d.kind==="IN"?"↓ IN":"↑ OUT"}</span></td><td className="px-4 py-3 font-medium text-slate-700">{d.source}</td><td className="px-4 py-3 text-slate-500">{d.description}</td><td className={`px-4 py-3 tabular-nums font-extrabold ${d.kind==="IN"?"text-emerald-600":"text-rose-600"}`}>{formatCurrency(d.amount)}</td><td className="px-4 py-3"><span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">{d.status}</span></td></tr>)}
          {!ov.dayBook.length && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">No transactions found.</td></tr>}</tbody></table></div></div>
      </div>

      {removeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Confirm remove team member">
          <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl">
            <h2 className="text-base font-semibold">Remove team member?</h2>
            <p className="mt-2 text-sm text-muted-foreground">Remove <span className="font-medium text-foreground">{removeTarget.name}</span> from the project team?</p>
            {removeError && <div className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-700">{removeError}</div>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={removing} onClick={() => { setRemoveTarget(null); setRemoveError(""); }} className="rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50">Cancel</button>
              <button type="button" disabled={removing} onClick={confirmRemove} className="flex items-center gap-1 rounded-md bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50">{removing && <Loader2 className="h-4 w-4 animate-spin" />} {removing ? "Removing..." : "Remove"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
