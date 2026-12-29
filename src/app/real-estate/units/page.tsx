"use client";
import { Suspense, useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { useSearchParams } from "next/navigation";
import { PROJECT_STATUS_LABELS } from "@/lib/constants";
import styles from "@/app/projects/projects.module.css";
import { realEstateApi, projectsApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import { Plus, Loader2, X, Pencil, Trash2, Eye, ArrowLeft, ArrowRight, Search, MapPin } from "lucide-react";
import Link from "next/link";
import FlatDetailModal from "@/components/flat-detail-modal";

interface Project {
  id: string;
  name: string;
  location: string;
  type: string;
  status: string;
  _count?: { propertyUnits: number };
}

async function loadProjects() {
  const projects: Project[] = [];
  for (let page = 1; ; page++) {
    const { data } = await projectsApi.getAll({ page: String(page), limit: "100", unitCount: "true" });
    projects.push(...data.data);
    if (!data.data.length || projects.length >= (data.total ?? projects.length)) return projects;
  }
}

interface UnitRow {
  id: string;
  unitNo: string;
  type: string;
  status: string;
  size?: number;
  sizeUnit?: string;
  price: number;
  projectId?: string;
  blockId?: string | null;
  roadId?: string | null;
  facing?: string | null;
  floor?: string | null;
  effectiveStatus?: string; listPrice?: number; salePrice?: number | null;
  sales?: { customerName: string; customerPhone?: string | null; dueAmount: number; saleAmount?: number }[];
  bookings?: { customerName: string; customerPhone?: string | null }[];
  description?: string | null;
  project: { id?: string; name: string };
  block?: { id?: string; name: string } | null;
  road?: { id?: string; name: string } | null;
}

const defaultForm = {
  projectId: "", blockId: "", roadId: "", unitNo: "", type: "FLAT", status: "AVAILABLE", size: "", sizeUnit: "SFT", price: "", facing: "", floor: "", description: "",
};

export default function RealEstateUnitsPage() {
  return <Suspense fallback={<Loader2 className="animate-spin" />}><UnitBrowser /></Suspense>;
}

function UnitBrowser() {
  const projectId = useSearchParams().get("projectId") || "";
  return <UnitList key={projectId} projectId={projectId} />;
}

function UnitList({ projectId }: { projectId: string }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");
  const [newSaleUnit, setNewSaleUnit] = useState<string | null>(null);
  const [selectedFlat, setSelectedFlat] = useState<string | null>(null);

  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    let current = true;
    setFailed(false);
    setLoading(true);
    Promise.all([
      loadProjects(),
      projectId ? realEstateApi.getUnits({ projectId }).then(response => response.data.data) : [],
    ]).then(([allProjects, projectUnits]) => {
      if (!current) return;
      setProjects(allProjects);
      setUnits(projectUnits);
    }).catch(() => {
      if (current) setFailed(true);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [projectId, revision]);

  const project = projects.find(item => item.id === projectId);
  const query = search.trim().toLowerCase();
  const matches = (value?: string | null) => value?.toLowerCase().includes(query);
  const visibleProjects = projects.filter(item => matches(item.name) || matches(item.location));
  const visibleUnits = units.filter(unit => {
    const buyer = unit.sales?.[0] || unit.bookings?.[0];
    return (!filterStatus || (unit.effectiveStatus || unit.status) === filterStatus) &&
      (matches(unit.unitNo) || matches(buyer?.customerName) || matches(buyer?.customerPhone));
  });

  function closeModal() {
    setShowModal(false);
    setEditId(null);
    setForm(defaultForm);
  }

  function openEdit(unit: UnitRow) {
    setEditId(unit.id);
    setForm({
      // Prefer the unit's own projectId; name match is only a fallback
      // (duplicate/renamed projects made the old lookup pick wrong/none).
      projectId: unit.projectId || unit.project?.id || projects.find((p) => p.name === unit.project.name)?.id || "",
      blockId: unit.blockId || unit.block?.id || "",
      roadId: unit.roadId || unit.road?.id || "",
      unitNo: unit.unitNo,
      type: unit.type,
      status: unit.status,
      size: unit.size ? String(unit.size) : "",
      sizeUnit: unit.sizeUnit || "SFT",
      price: String(unit.price),
      facing: unit.facing || "",
      floor: unit.floor || "",
      description: unit.description || "",
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const setupSale = new FormData(e.currentTarget).has("setupSale");
    setSaving(true);
    // Explicit payload: projectId must be sent on edit too, and
    // block/road/facing/description are preserved instead of wiped.
    const payload = {
      projectId: form.projectId,
      blockId: form.blockId || undefined,
      roadId: form.roadId || undefined,
      unitNo: form.unitNo,
      type: form.type,
      status: form.status,
      size: form.size ? parseFloat(form.size) : undefined,
      sizeUnit: form.sizeUnit || undefined,
      price: parseFloat(form.price) || 0,
      facing: form.facing || undefined,
      floor: form.floor || undefined,
      description: form.description || undefined,
    };
    try {
      if (editId) await realEstateApi.updateUnit(editId, payload);
      else {
        const created = await realEstateApi.createUnit(payload);
        if (setupSale) setNewSaleUnit(created.data.data.id);
      }
      closeModal();
      refresh();
    } catch (err: unknown) {
      showToast((err as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed to save unit", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!(await confirmAction("Delete this unit?"))) return;
    await realEstateApi.deleteUnit(id);
    refresh();
  }

  return (
    <MainLayout title="Flat / Land Units" subtitle={project?.name}>
      <div className={styles.portfolio}>
        {projectId && (
          <Link href="/real-estate/units" className="mb-4 inline-flex items-center gap-2 font-semibold text-brand-action">
            <ArrowLeft size={16} /> All projects
          </Link>
        )}
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 flex-auto items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 focus-within:border-brand-blue">
            <Search size={17} className="shrink-0 text-gray-500" />
            <input type="search" value={search} onChange={event => setSearch(event.target.value)}
              aria-label={projectId ? "Search units" : "Search projects"}
              placeholder={projectId ? "Unit number, buyer or phone" : "Search projects by name or location"}
              className="h-10 w-full min-w-0 outline-none" />
          </label>
          {projectId && (
            <select aria-label="Unit status" value={filterStatus} onChange={event => setFilterStatus(event.target.value)}
              className="h-10 rounded-lg border border-gray-200 bg-white px-3">
              <option value="">All statuses</option>
              {["AVAILABLE", "BOOKED", "SOLD", "HANDED_OVER", "HOLD"].map(status =>
                <option key={status} value={status}>{status.replace("_", " ")}</option>)}
            </select>
          )}
          <button disabled={!projects.length || (!!projectId && !project)}
            onClick={() => { setForm({ ...defaultForm, projectId }); setShowModal(true); }}
            className="flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-brand-action px-4 font-semibold text-white hover:bg-brand-ink disabled:opacity-50">
            <Plus size={16} /> Add Unit
          </button>
        </div>
        {loading ? (
          <div className={styles.empty}><Loader2 className="animate-spin text-brand-action" /></div>
        ) : failed ? (
          <div className={styles.empty} role="alert">Could not load data. <button onClick={refresh}>Retry</button></div>
        ) : !projectId ? (
          <div className={styles.grid}>
            {visibleProjects.map(item => (
              <Link key={item.id} href={{ pathname: "/real-estate/units", query: { projectId: item.id } }}
                className={styles.card} data-status={item.status}>
                <div className={styles.identity}>
                  <div className={styles.facade} aria-hidden="true"><i /><i /><i /></div>
                  <div className={styles.meta}>
                    <span className="inline-flex items-center rounded-full bg-white px-2 py-1 font-semibold">
                      {PROJECT_STATUS_LABELS[item.status.toLowerCase()] ?? item.status}
                    </span>
                    {item.type}
                  </div>
                  <h2>{item.name}</h2>
                  {item.location && <p><MapPin size={14} />{item.location}</p>}
                </div>
                <div className="flex items-center justify-between gap-2 px-5 py-4">
                  <span>{item._count && `${item._count.propertyUnits} units`}</span>
                  <span className="flex items-center gap-2 font-semibold text-brand-action">View units <ArrowRight size={16} /></span>
                </div>
              </Link>
            ))}
            {!visibleProjects.length && <p className={styles.empty}>{query ? "No matching projects" : "No projects yet"}</p>}
          </div>
        ) : !project ? (
          <p className={styles.empty}>Project not found</p>
        ) : (
          <div className={styles.grid}>
            {visibleUnits.map(unit => {
              const sale = unit.sales?.[0];
              const buyer = sale || unit.bookings?.[0];
              const status = unit.effectiveStatus || unit.status;
              const listPrice = unit.listPrice ?? unit.price;
              const salePrice = unit.salePrice ?? sale?.saleAmount;
              return (
                <article key={unit.id} className={styles.card}>
                  <button className="flex flex-1 cursor-pointer flex-col gap-4 p-5 text-left" onClick={() => setSelectedFlat(unit.id)}>
                    <span className="flex w-full flex-wrap items-center justify-between gap-2">
                      <strong className="text-xl tracking-tight">{unit.type} {unit.unitNo}</strong>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === "AVAILABLE" ? "bg-green-50 text-green-700" : status === "BOOKED" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-brand-action"}`}>
                        {status.replace("_", " ")}
                      </span>
                    </span>
                    <span className="text-xs text-gray-600">
                      {[unit.size && `${unit.size} ${unit.sizeUnit || ""}`, unit.floor && `Floor ${unit.floor}`, unit.block?.name, unit.road?.name, unit.facing].filter(Boolean).join(" · ")}
                    </span>
                    <span className="flex w-full flex-wrap justify-between gap-3 border-t border-gray-100 pt-3">
                      <span>List price<strong className="block">{formatCurrency(listPrice)}</strong></span>
                      {salePrice != null && <span>Sale price<strong className="block">{formatCurrency(salePrice)}</strong></span>}
                    </span>
                    {buyer && <span>{buyer.customerName}<span className="block text-xs text-gray-500">{buyer.customerPhone}</span></span>}
                    {sale && <span className={sale.dueAmount > 0 ? "text-red-700" : "text-green-700"}>Due {formatCurrency(sale.dueAmount)}</span>}
                  </button>
                  <footer className={styles.actions}>
                    <Link href={`/real-estate/units/${unit.id}`}><Eye size={16} /> Full details</Link>
                    <button aria-label={`Edit ${unit.unitNo}`} onClick={() => openEdit(unit)}><Pencil size={16} /></button>
                    <button aria-label={`Delete ${unit.unitNo}`} onClick={() => handleDelete(unit.id)}><Trash2 size={16} /></button>
                  </footer>
                </article>
              );
            })}
            {!visibleUnits.length && <p className={styles.empty}>{units.length ? "No matching units" : "No units in this project yet"}</p>}
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl mx-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">{editId ? "Edit Unit" : "Add Unit"}</h3>
              <button onClick={closeModal}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">Project *</label>
                  <select required value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                    <option value="">Select project</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Unit No *</label>
                  <input required value={form.unitNo} onChange={(e) => setForm({ ...form, unitNo: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Type *</label>
                  <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                    {["FLAT", "LAND", "SHOP", "OFFICE"].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Size</label>
                  <input value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Size Unit</label>
                  <input value={form.sizeUnit} onChange={(e) => setForm({ ...form, sizeUnit: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Price *</label>
                  <input required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                    {["AVAILABLE", "BOOKED", "SOLD", "HANDED_OVER", "HOLD"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Floor</label>
                  <input value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Facing</label>
                  <input value={form.facing} onChange={(e) => setForm({ ...form, facing: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={closeModal} className="px-4 py-2 text-sm border border-gray-200 rounded-lg">Cancel</button>
                {!editId && form.status === "AVAILABLE" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="setupSale" /> Add down payment and installments after saving</label>}
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-brand-action text-white rounded-lg">
                  {saving && <Loader2 className="w-3.5 h-3.5 inline animate-spin mr-2" />}{editId ? "Update" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    {newSaleUnit && <FlatDetailModal key={newSaleUnit} unitId={newSaleUnit} openSaleEditor onChanged={refresh} onClose={() => setNewSaleUnit(null)} />}
    <FlatDetailModal unitId={selectedFlat} onChanged={refresh} onClose={() => setSelectedFlat(null)} />
    </MainLayout>
  );
}
