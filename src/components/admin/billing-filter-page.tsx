"use client";
import { useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { StatCard } from "@/components/ui/stat-card";
import { billsApi, operationsApi, projectsApi } from "@/lib/api";
import { FileText, Loader2, Plus, X } from "lucide-react";
import { showToast } from "@/lib/feedback";
import { formatCurrency, formatDate } from "@/lib/utils";

interface BillingFilterPageProps {
  title: string;
  subtitle: string;
  mode:
    | "bill-invoice"
    | "period"
    | "adjustment"
    | "contractor-bills"
    | "labor-worker-bills"
    | "vendor-bills"
    | "contractor-work-orders"
    | "quotes";
}

export function BillingFilterPage({ title, subtitle, mode }: BillingFilterPageProps) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [form, setForm] = useState({ title: "", projectId: "", billedAmount: "", billingDate: "", dueDate: "", remarks: "" });
  const [saving, setSaving] = useState(false);
  const canCreate = ["period", "adjustment", "contractor-bills", "labor-worker-bills"].includes(mode);
  const typeMapCreate: Record<string, string> = { period: "PERCENTAGE", adjustment: "ADJUSTMENT", "contractor-bills": "CONTRACTOR", "labor-worker-bills": "LABOR" };
  async function handleCreate(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const res = await operationsApi.createBilling({ title: form.title, billingType: typeMapCreate[mode], projectId: form.projectId || undefined, billedAmount: Number(form.billedAmount || 0), billingDate: form.billingDate || undefined, dueDate: form.dueDate || undefined, remarks: form.remarks || undefined });
      setRows((prev) => [res.data.data, ...prev]);
      setShowCreate(false); setForm({ title: "", projectId: "", billedAmount: "", billingDate: "", dueDate: "", remarks: "" });
      showToast("Bill created", "success");
    } catch (err: unknown) {
      showToast((err as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed to create bill", "error");
    } finally { setSaving(false); }
  }

  useEffect(() => {
    async function fetchRows() {
      try {
        if (mode === "period" || mode === "adjustment" || mode === "contractor-bills" || mode === "labor-worker-bills") {
          const response = await operationsApi.getBilling();
          const data = response.data.data || [];
          const typeMap = {
            "contractor-bills": "CONTRACTOR",
            period: "PERCENTAGE",
            adjustment: "ADJUSTMENT",
            "labor-worker-bills": "LABOR",
          };
          setRows(data.filter((row: { billingType: string }) => row.billingType === typeMap[mode]));
        } else if (mode === "bill-invoice" || mode === "vendor-bills") {
          const response = await billsApi.getAll();
          setRows(response.data.data || []);
        } else if (mode === "contractor-work-orders") {
          const response = await projectsApi.getWorkOrders();
          setRows(response.data.data || []);
        } else if (mode === "quotes") {
          const response = await projectsApi.getQuotations();
          setRows(response.data.data || []);
        }
      } finally {
        setLoading(false);
      }
    }
    fetchRows();
    projectsApi.getAll().then((r) => setProjects(r.data.data || [])).catch(() => {});
  }, [mode]);

  const totalAmount = rows.reduce((sum, row) =>
    sum + Number(row.amount || row.totalAmount || row.billedAmount || 0), 0);

  const tableColumns = mode === "bill-invoice" || mode === "vendor-bills"
    ? [
        { key: "billNumber", header: "Bill No." },
        { key: "type", header: "Type" },
        {
          key: "supplier",
          header: "Supplier",
          render: (value: unknown) => String((value as { name?: string } | null)?.name ?? "-")
        },
        {
          key: "project",
          header: "Project",
          render: (value: unknown) => String((value as { name?: string } | null)?.name ?? "-")
        },
        {
          key: "po",
          header: "Purchase Order",
          render: (value: unknown) => String((value as { poNumber?: string } | null)?.poNumber ?? "-")
        },
        { key: "amount", header: "Amount", render: (value: unknown) => formatCurrency(Number(value || 0)) },
        { key: "billDate", header: "Bill Date", render: (value: unknown) => value ? formatDate(String(value)) : "-" },
        { key: "status", header: "Status" },
      ]
    : Object.keys(rows[0] || {}).slice(0, 7).map((key) => ({
        key,
        header: key.replace(/([A-Z])/g, " $1").trim(),
        render: (value: unknown) => {
          if (typeof value === "number") return formatCurrency(value);
          if (String(key).toLowerCase().includes("date") && value) return formatDate(String(value));
          if (typeof value === "object" && value !== null) {
            return String((value as { name?: string; title?: string }).name ?? (value as { title?: string }).title ?? "-");
          }
          return String(value ?? "-");
        },
      }));

  return (
    <MainLayout title={title} subtitle={subtitle}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Records" value={rows.length} icon={FileText} iconColor="text-blue-600" iconBg="bg-blue-50" />
        <StatCard title="Total Amount" value={formatCurrency(totalAmount)} icon={FileText} iconColor="text-green-600" iconBg="bg-green-50" />
        <StatCard title="Approved/Active" value={rows.filter((row) => ["APPROVED", "approved", "active", "draft"].includes(String(row.status || ""))).length} icon={FileText} iconColor="text-amber-600" iconBg="bg-amber-50" />
        <StatCard title="Pending" value={rows.filter((row) => String(row.status || "").toLowerCase().includes("pending") || String(row.status || "").toLowerCase().includes("draft")).length} icon={FileText} iconColor="text-purple-600" iconBg="bg-purple-50" />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between"><CardTitle>{title} Register</CardTitle>{canCreate && <button onClick={() => setShowCreate(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium"><Plus className="w-4 h-4" /> Create Bill</button>}</CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>
          ) : (
            <DataTable
              data={rows}
              columns={tableColumns}
            />
          )}
        </CardContent>
      </Card>
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">Create Bill</h3>
              <button onClick={() => setShowCreate(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-3">
              <input required placeholder="Bill title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
              <select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                <option value="">— Project (optional) —</option>
                {projects.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
              </select>
              <input required type="number" min="0" placeholder="Amount (৳) *" value={form.billedAmount} onChange={(e) => setForm({ ...form, billedAmount: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-gray-600">Billing date<input type="date" value={form.billingDate} onChange={(e) => setForm({ ...form, billingDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg mt-1" /></label>
                <label className="text-xs text-gray-600">Due date<input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg mt-1" /></label>
              </div>
              <input placeholder="Remarks" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white rounded-lg font-medium flex items-center gap-2">{saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Create Bill</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
