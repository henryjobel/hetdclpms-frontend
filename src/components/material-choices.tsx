"use client";
import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { realEstateApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
/* eslint-disable @typescript-eslint/no-explicit-any */

// Customer material choices (tiles, paint, fittings...) per flat.
// Shared by the project hub Materials tab and the flat detail page.
export const MATERIAL_STATUSES = ["PENDING", "CONFIRMED", "ORDERED", "DELIVERED", "INSTALLED", "REJECTED"];
const CATEGORIES = ["Tiles", "Paint", "Sanitary", "Electrical", "Door", "Window", "Kitchen", "Bathroom Fittings", "Flooring", "Ceiling", "Other"];
const inp = "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50";
const lbl = "block text-xs font-medium text-gray-700 mb-1";

export const matUnitNo = (m: any) => m?.unit?.unitNo || m?.unitNo || m?.flatNo || m?.flat || "";
export const matCustomer = (m: any) => m?.customerName || m?.customer?.name || m?.buyer?.name || m?.buyerName || "";
export const matItem = (m: any) => m?.item || m?.itemName || m?.material || m?.name || "";
export const matChoice = (m: any) => m?.choice || m?.selectedOption || m?.option || m?.selection || "";
export const matCost = (m: any) => Number(m?.estimatedCost ?? m?.cost ?? m?.price ?? m?.amount ?? 0) || 0;
const errMsg = (e: any, fallback: string) => e?.response?.data?.error || e?.response?.data?.message || fallback;

export default function MaterialChoices({
  choices, units = [], projectId, fixedUnitId, fixedCustomerName, onChanged, title = "Material Choices",
}: {
  choices: any[]; units?: any[]; projectId?: string; fixedUnitId?: string;
  fixedCustomerName?: string; onChanged: () => void | Promise<void>; title?: string;
}) {
  const empty = { unitId: fixedUnitId || "", customerName: fixedCustomerName || "", category: "Tiles", item: "", choice: "", brand: "", color: "", specification: "", quantity: "", unit: "", estimatedCost: "", status: "PENDING", notes: "" };
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<any>(empty);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const rows = (choices || []).filter((m) => {
    if (statusFilter && String(m.status || "PENDING").toUpperCase() !== statusFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return [matUnitNo(m), matCustomer(m), m.category, matItem(m), matChoice(m), m.brand, m.color]
      .some((v) => String(v || "").toLowerCase().includes(q));
  });
  const totalCost = rows.reduce((a, m) => a + matCost(m), 0);

  function openAdd() { setEditId(null); setForm({ ...empty, unitId: fixedUnitId || units[0]?.id || "" }); setShowForm(true); }
  function openEdit(m: any) {
    setEditId(m.id);
    setForm({
      unitId: m.unitId || m.unit?.id || fixedUnitId || "", customerName: matCustomer(m),
      category: m.category || "Other", item: matItem(m), choice: matChoice(m),
      brand: m.brand || "", color: m.color || "", specification: m.specification || m.spec || "",
      quantity: m.quantity ?? "", unit: m.unitName || m.measureUnit || (typeof m.unit === "string" ? m.unit : ""),
      estimatedCost: matCost(m) || "", status: String(m.status || "PENDING").toUpperCase(), notes: m.notes || m.note || "",
    });
    setShowForm(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.unitId && !fixedUnitId) { showToast("Flat select korun", "error"); return; }
    if (!String(form.item).trim() && !String(form.choice).trim()) { showToast("Item / choice likhun", "error"); return; }
    setBusy(true);
    // Send alias fields too — backend picks the names it knows.
    const payload: any = {
      projectId, unitId: form.unitId || fixedUnitId, customerName: form.customerName || undefined,
      category: form.category, item: form.item, itemName: form.item, material: form.item,
      choice: form.choice, selectedOption: form.choice, brand: form.brand || undefined,
      color: form.color || undefined, specification: form.specification || undefined,
      quantity: form.quantity === "" ? undefined : Number(form.quantity),
      unit: form.unit || undefined, unitName: form.unit || undefined,
      estimatedCost: form.estimatedCost === "" ? undefined : Number(form.estimatedCost),
      cost: form.estimatedCost === "" ? undefined : Number(form.estimatedCost),
      status: form.status, notes: form.notes || undefined,
    };
    try {
      if (editId) await realEstateApi.updateMaterialChoice(editId, payload);
      else await realEstateApi.createMaterialChoice(payload);
      showToast(editId ? "Material choice updated" : "Material choice added", "success");
      setShowForm(false); setEditId(null);
      await onChanged();
    } catch (err: any) { showToast(errMsg(err, "Save hoyni"), "error"); }
    finally { setBusy(false); }
  }

  async function changeStatus(m: any, status: string) {
    setBusy(true);
    try {
      try { await realEstateApi.updateMaterialChoiceStatus(m.id, status); }
      catch { await realEstateApi.updateMaterialChoice(m.id, { status }); }
      showToast("Status updated", "success");
      await onChanged();
    } catch (err: any) { showToast(errMsg(err, "Status update hoyni"), "error"); }
    finally { setBusy(false); }
  }

  async function remove(m: any) {
    if (!(await confirmAction(`"${matItem(m) || matChoice(m) || "Material choice"}" delete korben?`))) return;
    setBusy(true);
    try { await realEstateApi.deleteMaterialChoice(m.id); await onChanged(); }
    catch (err: any) { showToast(errMsg(err, "Delete hoyni"), "error"); }
    finally { setBusy(false); }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{title} ({rows.length}){totalCost > 0 ? ` · ${formatCurrency(totalCost)}` : ""}</CardTitle>
          <button onClick={openAdd} className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg shadow">
            <Plus className="w-3.5 h-3.5" /> Add Material Choice
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search flat / customer / item…" className={`${inp} max-w-xs`} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inp} max-w-[180px]`}>
            <option value="">All Status</option>
            {MATERIAL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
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
                    {units.map((u: any) => <option key={u.id} value={u.id}>{u.unitNo}{u.floor ? ` · Floor ${u.floor}` : ""} ({String(u.status || "").replace("_", " ")})</option>)}
                  </select></div>
              )}
              <div><label className={lbl}>Customer Name</label>
                <input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className={inp} placeholder="Buyer name" /></div>
              <div><label className={lbl}>Category</label>
                <input list="mat-categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inp} />
                <datalist id="mat-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></div>
              <div><label className={lbl}>Item *</label>
                <input value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} className={inp} placeholder="e.g. Floor tiles" /></div>
              <div><label className={lbl}>Customer Choice</label>
                <input value={form.choice} onChange={(e) => setForm({ ...form, choice: e.target.value })} className={inp} placeholder="e.g. Marble finish 24x24" /></div>
              <div><label className={lbl}>Brand</label>
                <input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className={inp} /></div>
              <div><label className={lbl}>Color</label>
                <input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className={inp} /></div>
              <div><label className={lbl}>Specification</label>
                <input value={form.specification} onChange={(e) => setForm({ ...form, specification: e.target.value })} className={inp} placeholder="Size / model / spec" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className={lbl}>Quantity</label>
                  <input type="number" step="any" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className={inp} /></div>
                <div><label className={lbl}>Unit</label>
                  <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inp} placeholder="sft / pcs" /></div>
              </div>
              <div><label className={lbl}>Estimated Cost (৳)</label>
                <input type="number" step="any" value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} className={inp} /></div>
              <div><label className={lbl}>Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inp}>
                  {[...new Set([form.status, ...MATERIAL_STATUSES])].filter(Boolean).map((s) => <option key={s} value={s}>{s}</option>)}
                </select></div>
              <div><label className={lbl}>Notes</label>
                <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inp} /></div>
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
              <th className="p-3">Item / Choice</th><th className="p-3">Brand / Color</th><th className="p-3">Qty</th>
              <th className="p-3">Est. Cost</th><th className="p-3">Status</th><th className="p-3"></th></tr></thead>
            <tbody>{rows.map((m: any) => {
              const st = String(m.status || "PENDING").toUpperCase();
              const uid = m.unitId || m.unit?.id;
              return (
                <tr key={m.id || `${matUnitNo(m)}-${matItem(m)}`} className="border-b hover:bg-amber-50/40">
                  <td className="p-3 font-semibold">{uid && !fixedUnitId
                    ? <Link href={`/real-estate/units/${uid}`} className="text-amber-600 hover:underline">{matUnitNo(m) || "Flat"}</Link>
                    : (matUnitNo(m) || "—")}</td>
                  <td className="p-3">{matCustomer(m) || "—"}</td>
                  <td className="p-3">{m.category || "—"}</td>
                  <td className="p-3"><span className="font-medium">{matItem(m) || "—"}</span>
                    {matChoice(m) && <span className="block text-xs text-gray-500">{matChoice(m)}</span>}
                    {(m.specification || m.spec) && <span className="block text-xs text-gray-400">{m.specification || m.spec}</span>}</td>
                  <td className="p-3">{[m.brand, m.color].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="p-3">{m.quantity != null ? `${m.quantity} ${m.unitName || (typeof m.unit === "string" ? m.unit : "")}` : "—"}</td>
                  <td className="p-3">{matCost(m) ? formatCurrency(matCost(m)) : "—"}</td>
                  <td className="p-3">
                    <select disabled={busy || !m.id} value={st} onChange={(e) => changeStatus(m, e.target.value)}
                      className={`px-2 py-1 rounded-full text-xs font-semibold border-0 cursor-pointer ${st === "INSTALLED" || st === "DELIVERED" ? "bg-green-50 text-green-700" : st === "REJECTED" ? "bg-red-50 text-red-700" : st === "ORDERED" || st === "CONFIRMED" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"}`}>
                      {[...new Set([st, ...MATERIAL_STATUSES])].map((s) => <option key={s} value={s}>{s}</option>)}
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
          <p className="p-6 text-sm text-gray-500">Kono material choice nai. Customer flat-er tiles / paint / fittings choose korle ekhane add korun.</p>
        )}
      </CardContent>
    </Card>
  );
}
