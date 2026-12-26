"use client";
import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { realEstateApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import FlatDetailModal from "@/components/flat-detail-modal";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
/* eslint-disable @typescript-eslint/no-explicit-any */

// Customer material choices (tiles, paint, fittings...) per flat.
// Shared by the project hub Materials tab and the flat detail page.
//
// Field names follow the backend MaterialChoice model exactly:
// category, itemName, choiceType (standard/premium/custom/none), extraCost,
// status (requested/approved/ordered/done/rejected), note, unitId,
// customerName. The backend has NO brand/color/quantity columns, so the UI
// must not offer them (they were silently dropped on save and always showed
// blank). Extra fields in a PUT body also make Prisma reject the update,
// so payloads below send only real columns.
export const MATERIAL_STATUSES = ["requested", "approved", "ordered", "done", "rejected"];
export const CHOICE_TYPES = ["standard", "premium", "custom", "none"];
const CATEGORIES = ["tiles", "paint", "sanitary", "electrical", "door", "window", "kitchen", "bathroom", "flooring", "ceiling", "other"];
const inp = "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50";
const lbl = "block text-xs font-medium text-gray-700 mb-1";
const cap = (s: any) => { const v = String(s || ""); return v ? v[0].toUpperCase() + v.slice(1) : ""; };

// Legacy rows may carry the old UI's uppercase statuses; normalize for display/filter.
export const matStatus = (m: any) => {
  const s = String(m?.status || "requested").toLowerCase();
  return s === "pending" ? "requested" : s === "confirmed" ? "approved"
    : s === "delivered" || s === "installed" ? "done" : s;
};
export const matUnitNo = (m: any, units: any[] = []) =>
  m?.unit?.unitNo || m?.unitNo || m?.flatNo || m?.flat ||
  units.find((u) => u.id && u.id === (m?.unitId || m?.unit?.id))?.unitNo || "";
export const matCustomer = (m: any) => m?.customerName || m?.customer?.name || m?.buyer?.name || m?.buyerName || "";
export const matItem = (m: any) => m?.itemName || m?.item || m?.material || m?.name || "";
export const matChoice = (m: any) => m?.choiceType || m?.choice || m?.selectedOption || m?.option || m?.selection || "";
export const matCost = (m: any) => Number(m?.extraCost ?? m?.estimatedCost ?? m?.cost ?? m?.price ?? m?.amount ?? 0) || 0;
export const matNote = (m: any) => m?.note || m?.notes || "";
const errMsg = (e: any, fallback: string) => e?.response?.data?.error || e?.response?.data?.message || fallback;

export default function MaterialChoices({
  choices, units = [], projectId, fixedUnitId, fixedCustomerName, onChanged, title = "Material Choices",
}: {
  choices: any[]; units?: any[]; projectId?: string; fixedUnitId?: string;
  fixedCustomerName?: string; onChanged: () => void | Promise<void>; title?: string;
}) {
  const empty = { unitId: fixedUnitId || "", customerName: fixedCustomerName || "", category: "tiles", itemName: "", choiceType: "standard", extraCost: "", status: "requested", note: "" };
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<any>(empty);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedFlat, setSelectedFlat] = useState<string | null>(null);

  const rows = (choices || []).filter((m) => {
    if (statusFilter && matStatus(m) !== statusFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return [matUnitNo(m, units), matCustomer(m), m.category, matItem(m), matChoice(m), matNote(m)]
      .some((v) => String(v || "").toLowerCase().includes(q));
  });
  const totalCost = rows.reduce((a, m) => a + matCost(m), 0);

  function openAdd() { setEditId(null); setForm({ ...empty, unitId: fixedUnitId || units[0]?.id || "" }); setShowForm(true); }
  function openEdit(m: any) {
    setEditId(m.id);
    setForm({
      unitId: m.unitId || m.unit?.id || fixedUnitId || "", customerName: matCustomer(m),
      category: String(m.category || "other").toLowerCase(), itemName: matItem(m),
      choiceType: CHOICE_TYPES.includes(String(matChoice(m)).toLowerCase()) ? String(matChoice(m)).toLowerCase() : "standard",
      extraCost: matCost(m) || "", status: matStatus(m), note: matNote(m),
    });
    setShowForm(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const unitId = form.unitId || fixedUnitId;
    if (!unitId) { showToast("Please select a flat", "error"); return; }
    if (!projectId) { showToast("Project not found — please refresh the page and try again", "error"); return; }
    if (!String(form.itemName).trim()) { showToast("Please enter an item", "error"); return; }
    const extraCost = form.extraCost === "" ? 0 : Number(form.extraCost);
    if (!Number.isFinite(extraCost) || extraCost < 0) { showToast("Please enter a valid extra cost (0 or more)", "error"); return; }
    setBusy(true);
    // Only real backend columns — unknown keys make Prisma reject PUT updates.
    const payload: any = {
      projectId, unitId, customerName: form.customerName.trim() || null,
      category: form.category, itemName: form.itemName.trim(), choiceType: form.choiceType,
      extraCost, status: form.status, note: form.note.trim() || null,
    };
    try {
      if (editId) await realEstateApi.updateMaterialChoice(editId, payload);
      else await realEstateApi.createMaterialChoice(payload);
      showToast(editId ? "Material choice updated" : "Material choice added", "success");
      setShowForm(false); setEditId(null);
      await onChanged();
    } catch (err: any) { showToast(errMsg(err, "Could not save"), "error"); }
    finally { setBusy(false); }
  }

  async function changeStatus(m: any, status: string) {
    setBusy(true);
    try {
      // No PATCH /material-choices/:id/status endpoint exists; PUT is the route.
      await realEstateApi.updateMaterialChoice(m.id, { status });
      showToast("Status updated", "success");
      await onChanged();
    } catch (err: any) { showToast(errMsg(err, "Could not update the status"), "error"); }
    finally { setBusy(false); }
  }

  async function remove(m: any) {
    if (!(await confirmAction(`Delete "${matItem(m) || "Material choice"}"?`))) return;
    setBusy(true);
    try { await realEstateApi.deleteMaterialChoice(m.id); showToast("Material choice deleted", "success"); await onChanged(); }
    catch (err: any) { showToast(errMsg(err, "Could not delete"), "error"); }
    finally { setBusy(false); }
  }

  return (
    <Card>
      <FlatDetailModal unitId={selectedFlat} onClose={() => setSelectedFlat(null)} />
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{title} ({rows.length}){totalCost > 0 ? ` · Extra ${formatCurrency(totalCost)}` : ""}</CardTitle>
          <button onClick={openAdd} className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg shadow">
            <Plus className="w-3.5 h-3.5" /> Add Material Choice
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search flat / customer / item…" className={`${inp} max-w-xs`} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inp} max-w-[180px]`}>
            <option value="">All Status</option>
            {MATERIAL_STATUSES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
          </select>
        </div>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        {showForm && (
          <form onSubmit={submit} className="m-4 p-4 border border-amber-200 bg-amber-50/50 rounded-xl">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-bold text-gray-800">{editId ? "Edit Material Choice" : "New Material Choice"}</p>
              <button type="button" onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {!fixedUnitId && (
                <div><label className={lbl}>Flat *</label>
                  <select required value={form.unitId} onChange={(e) => setForm({ ...form, unitId: e.target.value })} className={inp}>
                    <option value="">Select flat</option>
                    {units.map((u: any) => <option key={u.id} value={u.id}>Flat {u.unitNo}{u.floor ? ` · Floor ${u.floor}` : ""} ({String(u.status || "").replace("_", " ")})</option>)}
                  </select></div>
              )}
              <div><label className={lbl}>Customer Name</label>
                <input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className={inp} placeholder="Buyer name" /></div>
              <div><label className={lbl}>Category</label>
                <input list="mat-categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inp} />
                <datalist id="mat-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></div>
              <div><label className={lbl}>Item *</label>
                <input required value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} className={inp} placeholder="e.g. Premium marble tiles" /></div>
              <div><label className={lbl}>Choice Type</label>
                <select value={form.choiceType} onChange={(e) => setForm({ ...form, choiceType: e.target.value })} className={inp}>
                  {CHOICE_TYPES.map((t) => <option key={t} value={t}>{cap(t)}</option>)}
                </select></div>
              <div><label className={lbl}>Extra Cost (৳)</label>
                <input type="number" min="0" step="any" value={form.extraCost} onChange={(e) => setForm({ ...form, extraCost: e.target.value })} className={inp} placeholder="0" /></div>
              <div><label className={lbl}>Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inp}>
                  {MATERIAL_STATUSES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
                </select></div>
              <div className="sm:col-span-2"><label className={lbl}>Note (brand / color / specification)</label>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inp} placeholder="e.g. RAK Ceramics, white, 24x24" /></div>
            </div>
            <div className="flex gap-2 mt-4">
              <button disabled={busy} className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-sm font-bold rounded-lg">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} {editId ? "Update" : "Save"}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-lg">Cancel</button>
            </div>
          </form>
        )}
        {rows.length ? (
          <table className="w-full text-sm min-w-[820px]">
            <thead><tr className="text-left text-gray-500 border-b bg-gray-50">
              <th className="p-3">Flat</th><th className="p-3">Customer</th><th className="p-3">Category</th>
              <th className="p-3">Item</th><th className="p-3">Choice</th><th className="p-3">Note</th>
              <th className="p-3">Extra Cost</th><th className="p-3">Status</th><th className="p-3"></th></tr></thead>
            <tbody>{rows.map((m: any) => {
              const st = matStatus(m);
              const uid = m.unitId || m.unit?.id;
              const unitNo = matUnitNo(m, units);
              return (
                <tr key={m.id || `${unitNo}-${matItem(m)}`} className="border-b hover:bg-amber-50/40">
                  <td className="p-3 font-semibold">{uid && !fixedUnitId
                    ? <button onClick={() => setSelectedFlat(uid)} className="text-amber-600 hover:underline">{unitNo ? `Flat ${unitNo}` : "Flat detail"}</button>
                    : (unitNo ? `Flat ${unitNo}` : "—")}</td>
                  <td className="p-3">{matCustomer(m) || "—"}</td>
                  <td className="p-3 capitalize">{m.category || "—"}</td>
                  <td className="p-3 font-medium">{matItem(m) || "—"}</td>
                  <td className="p-3 capitalize">{matChoice(m) || "—"}</td>
                  <td className="p-3 text-gray-500">{matNote(m) || "—"}</td>
                  <td className="p-3">{matCost(m) ? formatCurrency(matCost(m)) : "—"}</td>
                  <td className="p-3">
                    <select disabled={busy || !m.id} value={st} onChange={(e) => changeStatus(m, e.target.value)}
                      className={`px-2 py-1 rounded-full text-xs font-semibold border-0 cursor-pointer ${st === "done" ? "bg-green-50 text-green-700" : st === "rejected" ? "bg-red-50 text-red-700" : st === "ordered" || st === "approved" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"}`}>
                      {[...new Set([st, ...MATERIAL_STATUSES])].map((s) => <option key={s} value={s}>{cap(s)}</option>)}
                    </select></td>
                  <td className="p-3 whitespace-nowrap">
                    <button disabled={busy || !m.id} onClick={() => openEdit(m)} className="p-1.5 text-gray-500 hover:text-amber-600" title="Edit"><Pencil className="w-4 h-4" /></button>
                    <button disabled={busy || !m.id} onClick={() => remove(m)} className="p-1.5 text-gray-500 hover:text-red-600" title="Delete"><Trash2 className="w-4 h-4" /></button>
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : (
          <p className="p-6 text-sm text-gray-500">No material choices yet. Add the customer's tile, paint, or fitting choices here.</p>
        )}
      </CardContent>
    </Card>
  );
}
