"use client";
import { useEffect, useMemo, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { realEstateApi } from "@/lib/api";
import { confirmAction, showToast } from "@/lib/feedback";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { Plus, Loader2, X, Trash2, Pencil, CalendarPlus } from "lucide-react";

interface BookingOption {
  id: string;
  bookingNo: string;
  customerPhone?: string;
  customerAddress?: string;
  customerName: string;
  status?: string;
  project: { id?: string; name: string };
  projectId: string;
  unit: { id?: string; unitNo: string; type: string };
  unitId: string;
}

interface Sale {
  id: string;
  saleNo: string;
  bookingId?: string | null;
  projectId?: string;
  unitId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  saleDate: string;
  saleAmount: number;
  paidAmount: number;
  downPayment?: number;
  installmentCount?: number | null;
  installmentAmount?: number | null;
  customerAddress?: string;
  dueAmount: number;
  status: string;
  remarks?: string;
  booking?: { id?: string } | null;
  project: { id?: string; name: string };
  unit: { id?: string; unitNo: string; type: string };
}

const defaultForm = {
  bookingId: "", projectId: "", unitId: "", customerName: "", customerPhone: "", customerEmail: "",
  saleDate: "", saleAmount: "", paidAmount: "", downPayment: "", installmentCount: "", installmentAmount: "", customerAddress: "", remarks: "",
};

export default function RealEstateSalesPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [bookings, setBookings] = useState<BookingOption[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [scheduleSale, setScheduleSale] = useState<Sale | null>(null);
  const [schedulePlan, setSchedulePlan] = useState<any>(null);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [planMonths, setPlanMonths] = useState("6");

  async function fetchAll() {
    try {
      const [sr, br] = await Promise.all([realEstateApi.getSales(), realEstateApi.getBookings()]);
      setSales(sr.data.data || []);
      // Keep ALL bookings: a converted sale's booking is no longer ACTIVE,
      // so filtering here made Edit Sale unable to preselect it.
      setBookings(br.data.data || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchAll(); }, []);

  function closeModal() {
    setShowModal(false);
    setEditId(null);
    setForm(defaultForm);
  }

  function openEdit(sale: Sale) {
    setEditId(sale.id);
    const unitId = sale.unitId || sale.unit?.id || "";
    const bookingId =
      sale.bookingId ||
      sale.booking?.id ||
      bookings.find((b) => unitId && (b.unitId || b.unit?.id) === unitId)?.id ||
      "";
    setForm({
      bookingId,
      projectId: sale.projectId || sale.project?.id || "",
      unitId,
      customerName: sale.customerName || "",
      customerPhone: sale.customerPhone || "",
      customerEmail: sale.customerEmail || "",
      saleDate: sale.saleDate ? new Date(sale.saleDate).toISOString().slice(0, 10) : "",
      saleAmount: String(sale.saleAmount || ""),
      paidAmount: String(sale.paidAmount || ""),
      downPayment: String(sale.downPayment || ""),
      installmentCount: String(sale.installmentCount || ""),
      installmentAmount: String(sale.installmentAmount || ""),
      customerAddress: sale.customerAddress || "",
      remarks: sale.remarks || "",
    });
    setShowModal(true);
  }

  function handleBookingSelect(id: string) {
    const booking = bookings.find((item) => item.id === id);
    setForm((prev) => ({
      ...prev,
      bookingId: id,
      // Clearing the dropdown while editing must not wipe the sale's
      // project/unit/customer.
      projectId: booking?.projectId || booking?.project?.id || prev.projectId,
      unitId: booking?.unitId || booking?.unit?.id || prev.unitId,
      customerName: booking?.customerName || prev.customerName,
      customerPhone: booking ? booking.customerPhone || "" : prev.customerPhone,
      customerAddress: booking ? booking.customerAddress || "" : prev.customerAddress,
    }));
  }

  // New Sale: ACTIVE bookings only. Edit Sale: also include the sale's own
  // booking (usually converted) so the dropdown can preselect it.
  const bookingOptions = useMemo(
    () => bookings.filter((b) => b.status === "ACTIVE" || (editId && b.id === form.bookingId)),
    [bookings, editId, form.bookingId]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        bookingId: form.bookingId || undefined,
        projectId: form.projectId || undefined,
        unitId: form.unitId || undefined,
        saleDate: form.saleDate ? new Date(form.saleDate).toISOString() : undefined,
        saleAmount: parseFloat(form.saleAmount) || 0,
        paidAmount: parseFloat(form.paidAmount) || parseFloat(form.downPayment) || 0,
        downPayment: parseFloat(form.downPayment) || 0,
        installmentCount: form.installmentCount ? parseInt(form.installmentCount) : undefined,
        installmentAmount: form.installmentAmount ? parseFloat(form.installmentAmount) : undefined,
      };
      if (editId) await realEstateApi.updateSale(editId, payload);
      else await realEstateApi.createSale(payload);
      closeModal();
      await fetchAll();
    } catch (err: unknown) {
      showToast((err as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed to save sale", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!(await confirmAction("Delete this sale?"))) return;
    await realEstateApi.deleteSale(id);
    await fetchAll();
  }

  async function handleInstallmentPlan(sale: Sale) {
    setScheduleSale(sale); setSchedulePlan(null); setScheduleLoading(true);
    try {
      const r = await realEstateApi.getSaleInstallmentPlan(sale.id);
      setSchedulePlan(r.data.data || null);
    } catch { showToast("Schedule load failed", "error"); }
    finally { setScheduleLoading(false); }
  }
  async function createPlanFromModal() {
    if (!scheduleSale) return;
    try {
      await realEstateApi.createSaleInstallmentPlan(scheduleSale.id, { months: parseInt(planMonths) || 6 });
      showToast("Installment plan created", "success");
      await handleInstallmentPlan(scheduleSale);
    } catch (err: unknown) {
      showToast((err as { response?: { data?: { error?: string } } })?.response?.data?.error || "Failed to create plan", "error");
    }
  }

  const totalSales = useMemo(() => sales.reduce((sum, item) => sum + item.saleAmount, 0), [sales]);
  const totalDue = useMemo(() => sales.reduce((sum, item) => sum + item.dueAmount, 0), [sales]);

  return (
    <MainLayout title="Flat / Land Sales" subtitle="Convert bookings into final property sales">
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-sm text-gray-500 mb-1">Total Sales</p>
          <p className="text-xl font-bold text-gray-900">৳{formatNumber(totalSales)}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-sm text-gray-500 mb-1">Total Due</p>
          <p className="text-xl font-bold text-red-600">৳{formatNumber(totalDue)}</p>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Sale List</CardTitle>
          <button onClick={() => setShowModal(true)} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500 text-white text-sm font-medium">
            <Plus className="w-4 h-4" /> New Sale
          </button>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>
          ) : (
            <DataTable
              data={sales as unknown as Record<string, unknown>[]}
              columns={[
                { key: "saleNo", header: "Sale No" },
                { key: "customerName", header: "Customer" },
                { key: "project", header: "Project", render: (_v, row) => (row as unknown as Sale).project.name },
                { key: "unit", header: "Unit", render: (_v, row) => `${(row as unknown as Sale).unit.unitNo} (${(row as unknown as Sale).unit.type})` },
                { key: "saleDate", header: "Date", render: (v) => formatDate(v as string) },
                { key: "saleAmount", header: "Sale Amount", render: (v) => formatCurrency(v as number) },
                { key: "paidAmount", header: "Paid", render: (v) => <span className="text-green-700">{formatCurrency(v as number)}</span> },
                { key: "dueAmount", header: "Due", render: (v) => <span className="text-red-600">{formatCurrency(v as number)}</span> },
                { key: "status", header: "Status" },
                { key: "id", header: "Actions", render: (v, row) => (
                  <div className="flex items-center gap-2">
                    <button title="Installment schedule" onClick={() => handleInstallmentPlan(row as unknown as Sale)} className="p-1.5 rounded-lg bg-amber-50 text-amber-600"><CalendarPlus className="w-3.5 h-3.5" /></button>
                    <button onClick={() => openEdit(row as unknown as Sale)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600"><Pencil className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDelete(v as string)} className="p-1.5 rounded-lg bg-red-50 text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                )},
              ]}
            />
          )}
        </CardContent>
      </Card>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl mx-4">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">{editId ? "Edit Sale" : "New Sale"}</h3>
              <button onClick={closeModal}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">From Booking *</label>
                  <select required={!editId} value={form.bookingId} onChange={(e) => handleBookingSelect(e.target.value)} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                    <option value="">Select booking</option>
                    {bookingOptions.map((b) => <option key={b.id} value={b.id}>{b.bookingNo} - {b.customerName} - {b.unit.unitNo}{b.status && b.status !== "ACTIVE" ? ` (${b.status})` : ""}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Customer *</label>
                  <input required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Phone *</label>
                  <input required type="tel" maxLength={50} value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Sale Date</label>
                  <input type="date" value={form.saleDate} onChange={(e) => setForm({ ...form, saleDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Sale Amount *</label>
                  <input required value={form.saleAmount} onChange={(e) => setForm({ ...form, saleAmount: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Paid Amount</label>
                  <input value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Down Payment (৳)</label>
                  <input type="number" min="0" value={form.downPayment} onChange={(e) => setForm({ ...form, downPayment: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Installment Count</label>
                  <input type="number" min="0" value={form.installmentCount} onChange={(e) => setForm({ ...form, installmentCount: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Installment Amount (৳ per installment)</label>
                  <input type="number" min="0" value={form.installmentAmount} onChange={(e) => setForm({ ...form, installmentAmount: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Buyer Address *</label>
                  <input required maxLength={500} value={form.customerAddress} onChange={(e) => setForm({ ...form, customerAddress: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={closeModal} className="px-4 py-2 text-sm border border-gray-200 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-amber-500 text-white rounded-lg">
                  {saving && <Loader2 className="w-3.5 h-3.5 inline animate-spin mr-2" />}{editId ? "Update Sale" : "Create Sale"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {scheduleSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setScheduleSale(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">Installment Schedule — {scheduleSale.customerName}{scheduleSale.customerPhone ? ` (${scheduleSale.customerPhone})` : ""}</h3>
              <button onClick={() => setScheduleSale(null)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-6">
              <p className="text-sm text-gray-600 mb-4">Sale {formatCurrency(scheduleSale.saleAmount)} · Paid {formatCurrency(scheduleSale.paidAmount)} · Due {formatCurrency(scheduleSale.dueAmount)}</p>
              {scheduleLoading ? <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>
              : !schedulePlan ? (
                <div className="space-y-3">
                  <p className="text-sm text-gray-600">This sale has no installment plan yet.</p>
                  {scheduleSale.dueAmount > 0 && <div className="flex items-center gap-2">
                    <label className="text-sm">Installments (months)</label>
                    <input type="number" min="1" value={planMonths} onChange={(e) => setPlanMonths(e.target.value)} className="w-24 px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                    <button onClick={createPlanFromModal} className="px-4 py-2 rounded-lg bg-amber-500 text-white text-sm font-medium">Create Plan</button>
                  </div>}
                </div>
              ) : (
                <table className="w-full text-sm"><thead><tr className="text-left text-gray-500 border-b">
                  <th className="p-2">#</th><th className="p-2">Due Date</th><th className="p-2">Amount</th><th className="p-2">Paid</th><th className="p-2">Remaining</th><th className="p-2">Status</th></tr></thead>
                  <tbody>{schedulePlan.schedule.map((r: any, i: number) => (
                    <tr key={r.id} className={`border-b ${r.overdue ? "bg-red-50" : ""}`}>
                      <td className="p-2">{i + 1}</td><td className="p-2">{formatDate(r.dueDate)}</td>
                      <td className="p-2">{formatCurrency(r.amount)}</td><td className="p-2 text-green-700">{formatCurrency(r.paidAmount)}</td>
                      <td className="p-2">{formatCurrency(r.remaining)}</td>
                      <td className="p-2">{r.overdue ? <span className="text-red-600 font-medium">Overdue {r.daysOverdue}d</span> : r.status}</td></tr>))}
                  </tbody></table>
              )}
            </div>
          </div>
        </div>
      )}
    </MainLayout>

  );
}
