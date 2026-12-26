"use client";
import { useCallback, useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { developerAgreementsApi, projectsApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Developer Agreement — Project-wise Land Owner Info (Henry, 2026-12-26):
// project name, type (Residential/Commercial/Plot), address, number of
// flat/floor, size, price per flat/floor + per sft, total price auto.
const TYPES = [
  ["RESIDENTIAL", "Residential"],
  ["COMMERCIAL", "Commercial"],
  ["PLOT", "Plot"],
] as const;
const typeLabel = (t: string) => TYPES.find(([k]) => k === t)?.[1] || t;
const inp = "w-full rounded-md border px-3 py-2 text-sm bg-background";
const empty = {
  projectId: "", projectName: "", projectType: "RESIDENTIAL",
  landOwnerName: "", landOwnerPhone: "", address: "",
  numberOfFlats: "", numberOfFloors: "", sizeSft: "",
  pricePerFlat: "", pricePerSft: "", notes: "",
};

// Same formula as backend src/lib/developer-agreement.ts
function calcTotal(f: any): number {
  const flats = Number(f.numberOfFlats || 0), floors = Number(f.numberOfFloors || 0);
  const count = flats > 0 ? flats : floors > 0 ? floors : 1;
  const perFlat = Number(f.pricePerFlat || 0);
  if (perFlat > 0) return Math.round(perFlat * count);
  const perSft = Number(f.pricePerSft || 0), size = Number(f.sizeSft || 0);
  if (perSft > 0 && size > 0) return Math.round(size * perSft * count);
  return 0;
}

export default function DeveloperAgreementPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [form, setForm] = useState<any>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await developerAgreementsApi.getAll();
      setRows(r.data.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Could not load the developer agreement list. Please check that the backend is deployed.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    projectsApi.getAll().then((p) => setProjects(p.data.data || p.data || [])).catch(() => {});
  }, [load]);

  function pickProject(id: string) {
    const p = projects.find((x) => x.id === id);
    setForm((f: any) => ({ ...f, projectId: id, projectName: p ? p.name : f.projectName, address: f.address || p?.location || "" }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice(""); setSaving(true);
    const payload = {
      ...form,
      projectId: form.projectId || undefined,
      numberOfFlats: Number(form.numberOfFlats || 0),
      numberOfFloors: Number(form.numberOfFloors || 0),
      sizeSft: Number(form.sizeSft || 0),
      pricePerFlat: Number(form.pricePerFlat || 0),
      pricePerSft: Number(form.pricePerSft || 0),
    };
    try {
      if (editingId) {
        const r = await developerAgreementsApi.update(editingId, payload);
        setRows((prev) => prev.map((x) => (x.id === editingId ? r.data.data : x)));
        setNotice("Updated successfully.");
      } else {
        const r = await developerAgreementsApi.create(payload);
        setRows((prev) => [r.data.data, ...prev.filter((x) => x.id !== r.data.data.id)]);
        setNotice("Added successfully.");
      }
      setForm(empty); setEditingId(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Could not save");
    } finally { setSaving(false); }
  }

  function edit(row: any) {
    setEditingId(row.id); setError(""); setNotice("");
    setForm({
      projectId: row.projectId || "", projectName: row.projectName || "",
      projectType: row.projectType || "RESIDENTIAL",
      landOwnerName: row.landOwnerName || "", landOwnerPhone: row.landOwnerPhone || "",
      address: row.address || "",
      numberOfFlats: row.numberOfFlats ?? "", numberOfFloors: row.numberOfFloors ?? "",
      sizeSft: row.sizeSft ?? "", pricePerFlat: row.pricePerFlat ?? "",
      pricePerSft: row.pricePerSft ?? "", notes: row.notes || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true); setError("");
    try {
      await developerAgreementsApi.delete(deleteTarget.id);
      setRows((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      if (editingId === deleteTarget.id) { setEditingId(null); setForm(empty); }
      setDeleteTarget(null); setNotice("Deleted successfully.");
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Could not delete");
    } finally { setDeleting(false); }
  }

  const grandTotal = rows.reduce((a, r) => a + (r.totalPrice || 0), 0);
  const total = calcTotal(form);

  return (
    <MainLayout title="Developer Agreement" subtitle="Project-wise Land Owner Info">
      <div className="space-y-4 p-4">
        <h1 className="text-2xl font-bold">Developer Agreement — Project-wise Land Owner Info</h1>
        <p className="text-sm text-muted-foreground">
          Project name, type (Residential / Commercial / Plot), address, number of flat/floor, size,
          price per flat/floor and per sft — the total price is calculated automatically.
        </p>
        {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {notice && <div className="rounded-md bg-green-50 p-3 text-sm text-green-700">{notice}</div>}

        <Card>
          <CardHeader><CardTitle>{editingId ? "Edit Developer Agreement" : "New Developer Agreement"}</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="text-sm">Linked Project (optional)
                <select className={inp} value={form.projectId} onChange={(e) => pickProject(e.target.value)}>
                  <option value="">— Select a project (optional) —</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="text-sm">Project Name *
                <input className={inp} required placeholder="e.g. HET Khadeza" value={form.projectName}
                  onChange={(e) => setForm({ ...form, projectName: e.target.value })} />
              </label>
              <label className="text-sm">Type *
                <select className={inp} value={form.projectType} onChange={(e) => setForm({ ...form, projectType: e.target.value })}>
                  {TYPES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label className="text-sm">Land Owner Name
                <input className={inp} placeholder="Land owner-er naam" value={form.landOwnerName}
                  onChange={(e) => setForm({ ...form, landOwnerName: e.target.value })} />
              </label>
              <label className="text-sm">Land Owner Phone
                <input className={inp} placeholder="Phone number" value={form.landOwnerPhone}
                  onChange={(e) => setForm({ ...form, landOwnerPhone: e.target.value })} />
              </label>
              <label className="text-sm">Address
                <input className={inp} placeholder="e.g. Sector 05, Road 404J, Plot 008, Jolshiri Abashon" value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </label>
              <label className="text-sm">Number of Flats
                <input className={inp} type="number" min="0" step="1" placeholder="e.g. 8" value={form.numberOfFlats}
                  onChange={(e) => setForm({ ...form, numberOfFlats: e.target.value })} />
              </label>
              <label className="text-sm">Number of Floors
                <input className={inp} type="number" min="0" step="1" placeholder="e.g. 8" value={form.numberOfFloors}
                  onChange={(e) => setForm({ ...form, numberOfFloors: e.target.value })} />
              </label>
              <label className="text-sm">Size (sft, per flat/floor)
                <input className={inp} type="number" min="0" placeholder="e.g. 2850" value={form.sizeSft}
                  onChange={(e) => setForm({ ...form, sizeSft: e.target.value })} />
              </label>
              <label className="text-sm">Price per Flat/Floor (৳)
                <input className={inp} type="number" min="0" placeholder="e.g. 24000000" value={form.pricePerFlat}
                  onChange={(e) => setForm({ ...form, pricePerFlat: e.target.value })} />
              </label>
              <label className="text-sm">Price per SFT (৳)
                <input className={inp} type="number" min="0" placeholder="e.g. 8421" value={form.pricePerSft}
                  onChange={(e) => setForm({ ...form, pricePerSft: e.target.value })} />
              </label>
              <label className="text-sm">Total Price (auto)
                <input className={inp + " font-bold"} readOnly value={formatCurrency(total)} />
              </label>
              <label className="text-sm md:col-span-3">Notes
                <input className={inp} placeholder="Optional note" value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
              <div className="flex items-center gap-2 md:col-span-3">
                <button disabled={saving} className="flex items-center gap-1 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {editingId ? "Update koro" : "Add koro"}
                </button>
                {editingId && (
                  <button type="button" onClick={() => { setEditingId(null); setForm(empty); }}
                    className="rounded-md border px-4 py-2 text-sm hover:bg-muted">Cancel edit</button>
                )}
                <span className="text-xs text-muted-foreground">
                  Total calculation: price per flat × number of flats; if not set, size × price per sft × flats/floors.
                </span>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Project-wise Land Owner Info ({rows.length}) — Grand Total: {formatCurrency(grandTotal)}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? <Loader2 className="animate-spin" /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left">
                    <th className="py-2">Project Name</th><th>Type</th><th>Land Owner</th><th>Address</th>
                    <th>Flat / Floor</th><th>Size (sft)</th><th>Price / Flat</th><th>Price / SFT</th>
                    <th>Total Price</th><th />
                  </tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b">
                        <td className="py-2 font-medium">{r.projectName}</td>
                        <td><Badge>{typeLabel(r.projectType)}</Badge></td>
                        <td>{r.landOwnerName || "-"}{r.landOwnerPhone ? <div className="text-xs text-muted-foreground">{r.landOwnerPhone}</div> : null}</td>
                        <td>{r.address || "-"}</td>
                        <td>{r.numberOfFlats || 0} flat / {r.numberOfFloors || 0} floor</td>
                        <td>{r.sizeSft ? Number(r.sizeSft).toLocaleString() : "-"}</td>
                        <td>{r.pricePerFlat ? formatCurrency(r.pricePerFlat) : "-"}</td>
                        <td>{r.pricePerSft ? formatCurrency(r.pricePerSft) : "-"}</td>
                        <td className="font-bold">{formatCurrency(r.totalPrice || 0)}</td>
                        <td>
                          <div className="flex gap-1">
                            <button onClick={() => edit(r)} className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted">
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button onClick={() => setDeleteTarget(r)} className="flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr><td colSpan={10} className="py-4 text-muted-foreground">
                        No developer agreements yet — add the first one using the form above.
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Confirm delete developer agreement">
          <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl">
            <h2 className="text-base font-semibold">Delete developer agreement?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Delete <span className="font-medium text-foreground">{deleteTarget.projectName}</span> ({typeLabel(deleteTarget.projectType)})?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={deleting} onClick={() => setDeleteTarget(null)}
                className="rounded-md border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50">Cancel</button>
              <button type="button" disabled={deleting} onClick={confirmDelete}
                className="flex items-center gap-1 rounded-md bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50">
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />} {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
