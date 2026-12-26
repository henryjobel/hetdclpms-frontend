"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MainLayout } from "@/components/layout/main-layout";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import styles from "./projects.module.css";
import { PROJECT_STATUS_LABELS } from "@/lib/constants";
import { projectsApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { MapPin, Plus, Search, Loader2, X, Pencil, Trash2, ArrowUpRight, CalendarDays, UserRound } from "lucide-react";
import Link from "next/link";

interface Project {
  id: string;
  name: string;
  location: string;
  type: string;
  status: string;
  budget: number;
  startDate: string;
  endDate: string;
  manager: string;
  totalUnits: number;
  soldUnits: number;
  description?: string;
}

const statusVariant: Record<string, "success" | "warning" | "gray" | "info" | "danger" | "default"> = {
  ACTIVE: "success",
  PLANNING: "default",
  ON_HOLD: "warning",
  COMPLETED: "gray",
  CANCELLED: "danger",
};

const defaultForm = {
  name: "", location: "", type: "Residential", status: "PLANNING",
  budget: "", startDate: "", endDate: "", manager: "",
  totalUnits: "", description: "",
};

function ProjectsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  const [loadFailed, setLoadFailed] = useState(false);

  async function fetchProjects() {
    setLoadFailed(false);
    try {
      // Search and totals cover the entire register, including subsequent API pages.
      const results: Project[] = [];
      let page = 1;
      while (true) {
        const { data } = await projectsApi.getAll({ page: String(page), limit: "100" });
        results.push(...data.data);
        if (!data.data.length || results.length >= (data.total ?? results.length)) break;
        page += 1;
      }
      setProjects(results);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchProjects(); }, []);
  // React to ?new=1 on every navigation (search click while already on /projects does not remount)
  useEffect(() => {
    if (searchParams.get("new") === "1") { setEditId(null); setForm(defaultForm); setError(""); setShowModal(true); }
  }, [searchParams]);

  function closeModal() {
    setShowModal(false);
    if (searchParams.get("new") === "1") router.replace("/projects", { scroll: false });
    setForm(defaultForm);
    setEditId(null);
    setError("");
  }

  function openEdit(project: Project) {
    setEditId(project.id);
    setForm({
      name: project.name,
      location: project.location,
      type: project.type,
      status: project.status,
      budget: String(project.budget),
      startDate: project.startDate.slice(0, 10),
      endDate: project.endDate.slice(0, 10),
      manager: project.manager,
      totalUnits: String(project.totalUnits),
      description: project.description || "",
    });
    setShowModal(true);
  }

  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return projects.filter(project =>
      [project.name, project.location, project.manager].some(value => value?.toLowerCase().includes(query))
    );
  }, [projects, search]);
  const filtered = matches.filter(project => filter === "all" || project.status === filter);
  const budget = projects.reduce((sum, project) => sum + project.budget, 0);
  const sold = projects.reduce((sum, project) => sum + project.soldUnits, 0);
  const units = projects.reduce((sum, project) => sum + project.totalUnits, 0);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const budget = Number(form.budget);
    const totalUnits = Number(form.totalUnits || 0);
    if (!Number.isFinite(budget) || budget < 0) {
      setError("Budget cannot be negative");
      return;
    }
    if (!Number.isInteger(totalUnits) || totalUnits < 0) {
      setError("Total units must be a whole number greater than or equal to zero");
      return;
    }
    if (form.endDate < form.startDate) {
      setError("End date cannot be before start date");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...form,
        budget,
        totalUnits,
        startDate: new Date(form.startDate).toISOString(),
        endDate: new Date(form.endDate).toISOString(),
      };
      if (editId) await projectsApi.update(editId, payload);
      else await projectsApi.create(payload);
      closeModal();
      fetchProjects();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || `Failed to ${editId ? "update" : "create"} project`);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!(await confirmAction("Delete this project and all related records?"))) return;
    try {
      await projectsApi.delete(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      showToast("Project deleted", "success");
      fetchProjects();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed to delete project";
      setError(msg);
      showToast(msg, "error");
    }
  }

  return (
    <MainLayout title="Projects">
      <div className={styles.portfolio}>
        <div className={styles.overview}>
          <div><span>Total budget</span><strong>{loading || loadFailed ? "—" : formatCurrency(budget)}</strong></div>
          <div><span>Active projects</span><strong>{loading || loadFailed ? "—" : projects.filter(p => p.status === "ACTIVE").length}</strong></div>
          <div><span>Completed</span><strong>{loading || loadFailed ? "—" : projects.filter(p => p.status === "COMPLETED").length}</strong></div>
          <div><span>Units sold</span><strong>{loading || loadFailed ? "—" : <>{sold} <small>/ {units}</small></>}</strong></div>
        </div>
        <section aria-label="Project register">
          <div className={styles.toolbar}>
            <label>
              <Search size={17} />
              <input type="search" aria-label="Search projects" placeholder="Search by name, location or manager"
                value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            <button onClick={() => { setError(""); setShowModal(true); }}>
              <Plus size={18} /> New Project
            </button>
          </div>
          <div className={styles.filters} aria-label="Filter by status" role="group">
            {Object.entries({ all: "All projects", ...PROJECT_STATUS_LABELS }).map(([key, label]) => {
              const status = key === "all" ? key : key.toUpperCase();
              const count = status === "all" ? matches.length : matches.filter(p => p.status === status).length;
              return (
                <button key={key} aria-pressed={filter === status} onClick={() => setFilter(status)}>
                  {label} <span>{loading || loadFailed ? "—" : count}</span>
                </button>
              );
            })}
          </div>
          {error && !showModal && <p role="alert" className="px-5 py-3 text-red-700">{error}</p>}
          {loading ? (
            <div className={styles.empty}><Loader2 aria-label="Loading projects" className="animate-spin" /></div>
          ) : loadFailed ? (
            <div className={styles.empty}>Could not load projects. <button onClick={() => { setLoading(true); fetchProjects(); }}>Retry</button></div>
          ) : filtered.length === 0 ? (
            <div className={styles.empty}>
              {projects.length ? <>No matching projects<button onClick={() => { setSearch(""); setFilter("all"); }}>Clear filters</button></> : "No projects yet"}
            </div>
          ) : (
            <div className={styles.grid}>
              {filtered.map(project => (
                <article className={styles.card} key={project.id} data-status={project.status}>
                  <header className={styles.identity}>
                    <div className={styles.facade} aria-hidden="true"><i /><i /><i /></div>
                    <div className={styles.meta}>
                      <Badge variant={statusVariant[project.status]} className="font-medium text-xs tracking-normal bg-white">
                        {PROJECT_STATUS_LABELS[project.status.toLowerCase()] ?? project.status}
                      </Badge>
                      {project.type}
                    </div>
                    <h2><Link href={`/projects/${project.id}`}>{project.name}</Link></h2>
                    <p><MapPin size={14} />{project.location}</p>
                  </header>
                  <div className={styles.details}>
                    <div className={styles.budget}>
                      <span>Project budget</span>
                      <strong>{formatCurrency(project.budget)}</strong>
                    </div>
                    <div className={styles.sales}>
                      <span>Units sold</span>
                      {project.totalUnits > 0 ? (
                        <>
                          <b>{project.soldUnits} / {project.totalUnits}</b>
                          <progress aria-label="Units sold" value={project.soldUnits} max={project.totalUnits} />
                        </>
                      ) : <b>No units</b>}
                    </div>
                    <p><UserRound size={15} /><span>Manager</span><b>{project.manager}</b></p>
                    <p><CalendarDays size={15} /><span>Schedule</span>
                      <b><time dateTime={project.startDate}>{formatDate(project.startDate)}</time> &ndash; <time dateTime={project.endDate}>{formatDate(project.endDate)}</time></b>
                    </p>
                  </div>
                  <footer className={styles.actions}>
                    <Link href={`/projects/${project.id}`} aria-label={`View ${project.name}`}>View project <ArrowUpRight size={16} /></Link>
                    <button onClick={() => openEdit(project)} aria-label={`Edit ${project.name}`} title="Edit project"><Pencil size={16} /></button>
                    <button onClick={() => handleDelete(project.id)} aria-label={`Delete ${project.name}`} title="Delete project"><Trash2 size={16} /></button>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Create Modal */}
      {showModal && (
        <div role="dialog" aria-label={editId ? "Edit Project" : "New Project"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">{editId ? "Edit Project" : "New Project"}</h3>
              <button aria-label="Close" onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">Project Name *</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">Location *</label>
                  <input required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Type</label>
                  <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue">
                    {["Residential", "Commercial", "Industrial", "Mixed Use"].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue">
                    <option value="PLANNING">Planning</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ON_HOLD">On Hold</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Budget (৳)</label>
                  <input type="number" required min="0" step="0.01" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Total Units</label>
                  <input type="number" min="0" step="1" value={form.totalUnits} onChange={(e) => setForm({ ...form, totalUnits: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Start Date *</label>
                  <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">End Date *</label>
                  <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">Manager Name *</label>
                  <input required value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={closeModal}
                  className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={saving}
                  className="px-4 py-2 text-sm bg-brand-action hover:bg-brand-ink disabled:opacity-60 text-white rounded-lg font-medium flex items-center gap-2">
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {editId ? "Update Project" : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsPageInner />
    </Suspense>
  );
}
