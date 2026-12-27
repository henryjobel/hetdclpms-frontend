"use client";
import { useCallback, useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { directoriesApi, projectsApi } from "@/lib/api";
import FlatDetailModal from "@/components/flat-detail-modal";
import { formatCurrency } from "@/lib/utils";
import { Loader2, Plus, Trash2 } from "lucide-react";

/* eslint-disable @typescript-eslint/no-explicit-any */
const TYPES = ["CONTRACTOR", "CONSULTANT", "ENGINEER", "ACCOUNTANT", "SUPPLIER", "OTHER"];
const inp = "w-full rounded-md border px-3 py-2 text-sm bg-background";

export default function DirectoriesPage() {
  const [tab, setTab] = useState("overview");
  const [dir, setDir] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [ov, setOv] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedFlat, setSelectedFlat] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<any>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [form, setForm] = useState<any>({ partyType: "CONTRACTOR", name: "", company: "", role: "", phone: "", email: "", contractValue: "", paidAmount: "" });

  const loadOverview = useCallback(async (pid: string) => {
    if (!pid) return;
    try { const r = await directoriesApi.getProjectOverview(pid); setOv(r.data.data); }
    catch { setError("Could not load the project overview. Please check that the backend is deployed."); }
  }, []);

  useEffect(() => { (async () => {
    try {
      const [d, p] = await Promise.allSettled([directoriesApi.getAll(), projectsApi.getAll()]);
      if (d.status === "fulfilled") setDir(d.value.data.data);
      if (p.status === "fulfilled") {
        const list = p.value.data.data || p.value.data || [];
        setProjects(list);
        if (list[0]) { setProjectId(list[0].id); loadOverview(list[0].id); }
      }
    } finally { setLoading(false); }
  })(); }, [loadOverview]);

  async function addParty(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      const r = await directoriesApi.createParty({ ...form, projectId, contractValue: Number(form.contractValue || 0), paidAmount: Number(form.paidAmount || 0) });
      const created = r.data.data;
      if (created) setOv((prev: any) => prev ? { ...prev, parties: [...prev.parties.filter((x: any) => x.id !== created.id), created] } : prev);
      setForm((f: any) => ({ partyType: f.partyType, name: "", company: "", role: "", phone: "", email: "", contractValue: "", paidAmount: "" }));
      await loadOverview(projectId);
      const d = await directoriesApi.getAll(); setDir(d.data.data);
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
      await loadOverview(projectId);
      const d = await directoriesApi.getAll(); setDir(d.data.data);
    } catch (err: any) {
      const msg = err?.response?.data?.error || "Could not remove";
      setRemoveError(msg); setError(msg);
    } finally { setRemoving(false); }
  }

  const dirRows = (rows: any[], extra: (r: any) => string) => (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="border-b text-left"><th className="py-2">Name</th><th>Company / Specialty</th><th>Phone</th><th>Email</th><th>Projects</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-b"><td className="py-2 font-medium">{r.name}</td><td>{extra(r)}</td><td>{r.phone || "-"}</td><td>{r.email || "-"}</td>
        <td>{[...new Set([...(r.projects || []), ...(r.assignments || r.designRecords || []).map((a: any) => a.project?.name)].filter(Boolean))].join(", ") || "-"}</td></tr>)}
        {!rows.length && <tr><td colSpan={5} className="py-4 text-muted-foreground">No records found.</td></tr>}</tbody></table></div>
  );

  return (
    <MainLayout title="Directories & Project Team">
      <div className="space-y-4 p-4">
        <h1 className="text-2xl font-bold">Directories &amp; Project Team</h1>
        <p className="text-sm text-muted-foreground">Contractor Directory, Consultant Directory, who is working on the project (contractor / consultant / engineer / accountant / supplier), flat buyers with down payments and installments, and the day-to-day account — all in one place.</p>
        {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="flex flex-wrap gap-2">
          {[["overview", "Project Overview"], ["contractors", "Contractor Directory"], ["consultants", "Consultant Directory"], ["suppliers", "Supplier Directory"]].map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-2 text-sm ${tab === k ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{label}</button>
          ))}
        </div>
        {loading ? <Loader2 className="animate-spin" /> : tab === "contractors" ? <Card><CardContent className="pt-4">{dirRows(dir?.contractors || [], (r) => r.specialty || "-")}</CardContent></Card>
          : tab === "consultants" ? <Card><CardContent className="pt-4">{dirRows(dir?.consultants || [], (r) => [r.company, r.consultantType].filter(Boolean).join(" · ") || "-")}</CardContent></Card>
          : tab === "suppliers" ? <Card><CardContent className="pt-4">{dirRows(dir?.suppliers || [], (r) => r.contact || "-")}</CardContent></Card>
          : (
          <>
            <div className="flex items-center gap-2"><label className="text-sm font-medium">Project:</label>
              <select className={inp + " max-w-sm"} value={projectId} onChange={(e) => { setProjectId(e.target.value); loadOverview(e.target.value); }}>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></div>
            {ov && <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[["Total Budget", ov.totals.budget], ["Flat List Value", ov.totals.listValue], ["Sell Value", ov.totals.sellValue], ["Collected", ov.totals.collected],
                  ["Due", ov.totals.due], ["Team Contract", ov.totals.partyContract], ["Team Paid", ov.totals.partyPaid], ["Expense", ov.totals.expenseTotal]].map(([l, v]: any) => (
                  <Card key={l}><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">{l}</CardTitle></CardHeader>
                    <CardContent className="text-lg font-bold">{formatCurrency(v || 0)}</CardContent></Card>))}
              </div>
              <p className="text-sm">Flats: {ov.totals.flatsSold}/{ov.totals.flatsTotal} sold</p>

              <Card><CardHeader><CardTitle>Project Team — Who Is Working</CardTitle></CardHeader><CardContent>
                <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="py-2">Type</th><th>Name</th><th>Role/Company</th><th>Phone</th><th>Contract</th><th>Paid</th><th>Due</th><th /></tr></thead>
                <tbody>
                  {ov.parties.map((p: any) => <tr key={p.id} className="border-b"><td className="py-2"><Badge>{p.partyType}</Badge></td><td className="font-medium">{p.name}</td><td>{p.role || p.company || "-"}</td><td>{p.phone || "-"}</td><td>{formatCurrency(p.contractValue)}</td><td>{formatCurrency(p.paidAmount)}</td><td>{formatCurrency(p.contractValue - p.paidAmount)}</td>
                    <td><button onClick={() => removeParty(p)} className="flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /> Remove</button></td></tr>)}
                  {ov.contractorAssigns.map((c: any) => <tr key={c.id} className="border-b"><td className="py-2"><Badge>CONTRACTOR</Badge></td><td className="font-medium">{c.contractor?.name}</td><td>{c.contractor?.specialty || "-"}</td><td>{c.contractor?.phone || "-"}</td><td>{formatCurrency(c.contractValue)}</td><td>{formatCurrency(c.paid)}</td><td>{formatCurrency(c.contractValue - c.paid)}</td><td /></tr>)}
                  {ov.designRecords.filter((d: any) => d.consultant).map((d: any) => <tr key={d.id} className="border-b"><td className="py-2"><Badge>CONSULTANT</Badge></td><td className="font-medium">{d.consultant.name}</td><td>{d.consultant.company || d.consultant.consultantType}</td><td>{d.consultant.phone || "-"}</td><td>{formatCurrency(d.feeAmount)}</td><td>{formatCurrency(d.paidAmount)}</td><td>{formatCurrency(d.feeAmount - d.paidAmount)}</td><td /></tr>)}
                </tbody></table></div>
                <form onSubmit={addParty} className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
                  <select className={inp} value={form.partyType} onChange={(e) => setForm({ ...form, partyType: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
                  <input className={inp} placeholder="Name *" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  <input className={inp} placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                  <input className={inp} placeholder="Role (e.g. Site Engineer)" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
                  <input className={inp} placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  <input className={inp} placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  <input className={inp} type="number" min="0" placeholder="Contract value ৳" value={form.contractValue} onChange={(e) => setForm({ ...form, contractValue: e.target.value })} />
                  <input className={inp} type="number" min="0" placeholder="Paid ৳" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} />
                  <button className="flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"><Plus className="h-4 w-4" /> Project-e add koro</button>
                </form>
              </CardContent></Card>

              <FlatDetailModal unitId={selectedFlat} onChanged={() => loadOverview(projectId)} onClose={() => setSelectedFlat(null)} />
              <Card><CardHeader><CardTitle>Flats &amp; Buyers — price, sale, down payment, installments <span className="text-xs font-normal text-gray-400">— click a flat row for full details</span></CardTitle></CardHeader><CardContent>
                <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="py-2">Flat</th><th>List Price</th><th>Status</th><th>Buyer</th><th>Phone</th><th>Sell Price</th><th>Down Payment</th><th>Paid</th><th>Due</th><th>Installment</th></tr></thead>
                <tbody>{ov.flats.map((f: any) => <tr key={f.unitId} onClick={() => setSelectedFlat(f.unitId)} title="Click: full details popup" className="border-b cursor-pointer hover:bg-amber-50/60"><td className="py-2 font-bold text-amber-700">{f.unitNo} ({f.type})</td><td>{formatCurrency(f.listPrice)}</td><td><Badge>{f.effectiveStatus || f.status}</Badge></td>
                  <td>{f.buyer?.name || "-"}</td><td>{f.buyer?.phone || "-"}</td><td>{f.buyer?.sellPrice != null ? formatCurrency(f.buyer.sellPrice) : f.salePrice != null ? formatCurrency(f.salePrice) : "-"}</td>
                  <td>{f.buyer?.downPayment != null ? formatCurrency(f.buyer.downPayment) : "-"}</td><td>{f.buyer?.paidAmount != null ? formatCurrency(f.buyer.paidAmount) : "-"}</td>
                  <td>{f.buyer?.dueAmount != null ? formatCurrency(f.buyer.dueAmount) : "-"}</td>
                  <td>{f.buyer?.installmentCount ? `${f.buyer.installmentCount} × ${formatCurrency(f.buyer.installmentAmount || 0)}` : f.installment ? `${f.installment.schedule.length} installments` : "-"}</td></tr>)}
                  {!ov.flats.length && <tr><td colSpan={10} className="py-4 text-muted-foreground">No flats/units in this project yet — add one from Real Estate → Units.</td></tr>}</tbody></table></div>
              </CardContent></Card>

              <Card><CardHeader><CardTitle>Day-to-Day Account</CardTitle></CardHeader><CardContent>
                <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="py-2">Date</th><th>In/Out</th><th>Source</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>{ov.dayBook.slice(0, 100).map((d: any, i: number) => <tr key={i} className="border-b"><td className="py-2">{new Date(d.date).toLocaleDateString()}</td>
                  <td><Badge variant={d.kind === "IN" ? "default" : "gray"}>{d.kind}</Badge></td><td>{d.source}</td><td>{d.description}</td><td>{formatCurrency(d.amount)}</td><td>{d.status}</td></tr>)}
                  {!ov.dayBook.length && <tr><td colSpan={6} className="py-4 text-muted-foreground">No transactions found.</td></tr>}</tbody></table></div>
              </CardContent></Card>
            </>}
          </>)}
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
    </MainLayout>
  );
}
