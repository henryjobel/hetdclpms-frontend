"use client";
import BankNameInput from "@/components/bank-name-input";
import { useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { accountsApi } from "@/lib/api";
import { localDay } from "@/components/payment-history";
import { confirmAction, showToast } from "@/lib/feedback";
import { CreditCard, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

interface BankAccount {
  type: string;
  id: string;
  name: string;
  bankName: string;
  accountNo: string;
}

interface ChequeRow {
  installmentId?: string;
  id: string;
  issuingBank?: string;
  chequeNo: string;
  bankAccountId?: string | null;
  receivedAs?: "CASH" | "BANK";
  type: string;
  status: string;
  payeeName: string;
  amount: number;
  issueDate: string;
  chequeDate: string;
  depositedDate?: string;
  clearedDate?: string;
  remarks?: string;
  bankAccount?: { name: string; bankName: string; accountNo: string };
}

const defaultForm = {
  issuingBank: "",
  chequeNo: "",
  bankAccountId: "",
  type: "ISSUED",
  status: "PENDING",
  payeeName: "",
  amount: "",
  issueDate: "",
  chequeDate: "",
  clearedDate: "",
  remarks: "",
};

export default function ChequesPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [rows, setRows] = useState<ChequeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [clearing, setClearing] = useState<ChequeRow | null>(null);
  const [depositOnly, setDepositOnly] = useState(false);
  const [depositDate, setDepositDate] = useState("");
  const [filter, setFilter] = useState("");
  const [method, setMethod] = useState<"CASH" | "BANK" | "">("");
  const [destination, setDestination] = useState("");
  const [receivedDate, setReceivedDate] = useState(localDay());
  const [saving, setSaving] = useState(false);

  async function fetchAll() {
    try {
      const [accountRes, chequeRes] = await Promise.all([
        accountsApi.getBankAccounts(),
        accountsApi.getCheques(),
      ]);
      setAccounts(accountRes.data.data || []);
      setRows(chequeRes.data.data || []);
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

  function openEdit(row: ChequeRow) {
    setEditId(row.id);
    setForm({
      issuingBank: row.issuingBank ?? "",
      chequeNo: row.chequeNo,
      bankAccountId: row.bankAccountId ?? "",
      type: row.type,
      status: row.status,
      payeeName: row.payeeName,
      amount: String(row.amount),
      issueDate: row.issueDate ? new Date(row.issueDate).toISOString().slice(0, 10) : "",
      chequeDate: row.chequeDate ? new Date(row.chequeDate).toISOString().slice(0, 10) : "",
      clearedDate: row.clearedDate ? new Date(row.clearedDate).toISOString().slice(0, 10) : "",
      remarks: row.remarks || "",
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        amount: parseFloat(form.amount) || 0,
        issueDate: form.issueDate ? new Date(form.issueDate).toISOString() : undefined,
        chequeDate: form.chequeDate ? new Date(form.chequeDate).toISOString() : undefined,
        clearedDate: form.clearedDate ? new Date(form.clearedDate).toISOString() : undefined,
      };
      if (editId) await accountsApi.updateCheque(editId, payload);
      else await accountsApi.createCheque(payload);
      closeModal();
      fetchAll();
    } catch (err) {
      showToast((err as { response?: { data?: { error?: string } } }).response?.data?.error || "Could not save cheque", "error");
    } finally {
      setSaving(false);
    }
  }

  async function markCheque(row: ChequeRow, status: string) {
    if (saving) return;
    if (status !== "CLEARED" && status !== "DEPOSITED" && !await confirmAction("Mark cheque #" + row.chequeNo + " (" + formatCurrency(row.amount) + ") as " + status.toLowerCase() + "?")) return;
    setSaving(true);
    try {
      await accountsApi.changeInstallmentCheque(row.id, status === "CLEARED"
        ? { status, receivedAs: method, bankAccountId: destination || null, clearedDate: receivedDate, depositedDate: depositDate || undefined }
        : status === "DEPOSITED" ? { status, depositedDate: depositDate }
        : { status });
      setClearing(null);
      await fetchAll();
      showToast(status === "CLEARED" ? "Cheque cleared and installment balance updated" : "Cheque status updated", "success");
    } catch (err) {
      showToast((err as { response?: { data?: { error?: string } } }).response?.data?.error || "Could not update cheque", "error");
    } finally { setSaving(false); }
  }

  const destinations = accounts.filter(a => (a.type.toLowerCase() === "cash") === (method === "CASH"));
  function openClearance(row: ChequeRow, deposit = false) {
    setDepositOnly(deposit);
    setDepositDate(deposit ? localDay() : "");
    setMethod("");
    setDestination("");
    setReceivedDate(localDay());
    setClearing(row);
  }

  const upcoming = rows.filter(r => r.installmentId && ["PENDING", "DEPOSITED"].includes(r.status))
    .sort((a,b) => a.chequeDate.localeCompare(b.chequeDate));

  async function handleDelete(id: string) {
    if (!(await confirmAction("Delete this cheque entry?"))) return;
    await accountsApi.deleteCheque(id);
    fetchAll();
  }

  return (
    <MainLayout title="Cheque Management" subtitle="Track received and issued cheques, clearance and status movement">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Cheque Entries" value={rows.length} icon={CreditCard} iconColor="text-blue-600" iconBg="bg-blue-50" />
        <StatCard title="Pending" value={rows.filter((row) => row.status === "PENDING").length} icon={CreditCard} iconColor="text-amber-600" iconBg="bg-amber-50" />
        <StatCard title="Cleared" value={rows.filter((row) => row.status === "CLEARED").length} icon={CreditCard} iconColor="text-green-600" iconBg="bg-green-50" />
        <StatCard title="Total Amount" value={formatCurrency(rows.reduce((sum, row) => sum + row.amount, 0))} icon={CreditCard} iconColor="text-purple-600" iconBg="bg-purple-50" />
      </div>

      {clearing && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
        <form role="dialog" aria-modal="true" aria-label={depositOnly ? "Record deposit" : "Clear cheque"} className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          onSubmit={event => { event.preventDefault(); void markCheque(clearing, depositOnly ? "DEPOSITED" : "CLEARED"); }}>
          <fieldset disabled={saving} className="space-y-4 text-sm">
            <h2 className="text-lg font-semibold">{depositOnly ? "Record deposit" : "Clear cheque"} #{clearing.chequeNo}</h2>
            <p>{clearing.payeeName} / {clearing.remarks} / <b>{formatCurrency(clearing.amount)}</b></p>
            <p className="text-xs text-slate-600">Cheque received {localDay(clearing.issueDate)} · Planned deposit {localDay(clearing.chequeDate)}</p>
            {clearing.depositedDate ? <p>Deposited on {localDay(clearing.depositedDate)}</p> :
              <label className="block">Actual deposit date{!depositOnly && " (optional)"}
                <input required={depositOnly} className="mt-1 block w-full rounded-lg border p-2" type="date"
                  min={localDay(clearing.issueDate)} max={localDay()} value={depositDate} onChange={e => setDepositDate(e.target.value)} />
              </label>}
            {depositOnly ? <p className="text-slate-600">This records the deposit only. Confirm receipt when the money arrives.</p> : <>
            <label className="block">Money received on
              <input required className="mt-1 block w-full rounded-lg border p-2" type="date" min={depositDate || localDay(clearing.depositedDate || clearing.issueDate)} max={localDay()}
                value={receivedDate} onChange={e => setReceivedDate(e.target.value)} />
            </label>
            <fieldset><legend className="mb-2 font-semibold">Where did you receive the money?</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["CASH", "BANK"] as const).map(value => <label key={value} className={"flex cursor-pointer items-center gap-2 rounded-lg border p-3 " + (method === value ? "border-blue-500 bg-blue-50" : "")}>
                  <input type="radio" name="receivedAs" required value={value} checked={method === value}
                    onChange={() => { setMethod(value); setDestination(value === "BANK" ? clearing.bankAccountId || "" : ""); }} />
                  {value === "CASH" ? "Cash" : "Bank account"}
                </label>)}
              </div>
            </fieldset>
            {method && <label className="block">{method === "CASH" ? "Cash account" : "Credited bank account"}
              <select required={method === "BANK"} className="mt-1 block w-full rounded-lg border p-2" value={destination} onChange={e => setDestination(e.target.value)}>
                <option value="">{method === "CASH" ? "Cash in hand" : "Select bank account"}</option>
                {destinations.map(a => <option key={a.id} value={a.id}>{a.name} / {a.bankName} / {a.accountNo}</option>)}
              </select>
            </label>}
            {method === "BANK" && !destinations.length && <p><a target="_blank" rel="noreferrer" className="underline" href="/accounts/bank-reconciliation">Add bank account</a> then <button type="button" className="underline" onClick={fetchAll}>refresh</button>.</p>}
            </>}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setClearing(null)}>Cancel</button>
              <button disabled={!depositOnly && (!method || (method === "BANK" && !destination))} className="rounded-lg bg-green-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{depositOnly ? "Save deposit" : "Confirm receipt"}</button>
            </div>
          </fieldset>
        </form>
      </div>}
      {upcoming.length > 0 && <Card className="mb-5">
        <details>
          <summary className="cursor-pointer p-4 text-sm font-semibold">
            Installment cheques to process ({upcoming.length})
            <span className="ml-3 font-normal text-slate-600">{upcoming.filter(r => r.status === "PENDING").length} in hand · {upcoming.filter(r => r.status === "DEPOSITED").length} deposited</span>
          </summary>
          <div className="flex flex-wrap items-center justify-between gap-2 border-y bg-slate-50 px-4 py-2 text-xs">
            <span>Planned dates are reminders. Record the actual dates when you process a cheque.</span>
            <select aria-label="Filter installment cheques" className="rounded-lg border bg-white p-2" value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="">All open cheques</option><option value="PENDING">In hand</option><option value="DEPOSITED">Deposited</option>
            </select>
          </div>
        <CardContent className="max-h-80 divide-y overflow-y-auto">
          {filter && !upcoming.some(r => r.status === filter) && <p className="py-4 text-sm">No cheques in this group.</p>}
          {upcoming.filter(r => !filter || r.status === filter).map(r => {
            const date = localDay(r.chequeDate);
            const ready = date <= localDay() && r.status === "PENDING";
            return <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div><b className={ready ? "text-amber-800" : "text-slate-600"}>{r.depositedDate ? "Deposited " + localDay(r.depositedDate) : "Planned deposit " + date}</b>
                <p>#{r.chequeNo} / {r.payeeName} / {r.remarks} / {r.issuingBank || "Unknown issuer"}{r.bankAccount && " / Planned: " + r.bankAccount.name}</p>
                <p>{formatCurrency(r.amount)} / {r.status}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {r.status === "PENDING" && <button disabled={saving} onClick={() => openClearance(r, true)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Record deposit</button>}
                <button disabled={saving} onClick={() => openClearance(r)} className="rounded-lg bg-green-700 px-3 py-2 text-white disabled:opacity-40">Clear cheque</button>
                <button disabled={saving} onClick={() => markCheque(r,"BOUNCED")} className="rounded-lg border px-3 py-2 text-red-700">Bounced</button>
                <button disabled={saving} onClick={() => markCheque(r,"CANCELLED")} className="rounded-lg border px-3 py-2">Cancel</button>
              </div>
            </div>;
          })}
        </CardContent>
        </details>
      </Card>}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Cheque Register</CardTitle>
          <button onClick={() => setShowModal(true)} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500 text-white text-sm font-medium">
            <Plus className="w-4 h-4" /> Add Cheque
          </button>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>
          ) : (
            <DataTable
              data={rows as unknown as Record<string, unknown>[]}
              columns={[
                { key: "chequeNo", header: "Cheque No" },
                { key: "receivedAs", header: "Received as", render: (v, row) => v ? String(v) : row.installmentId && row.status === "CLEARED" ? "BANK" : "-" },
                { key: "issueDate", header: "Issued / received", render: v => v ? localDay(String(v)) : "-" },
                { key: "depositedDate", header: "Deposited on", render: v => v ? localDay(String(v)) : "-" },
                { key: "clearedDate", header: "Cleared on", render: v => v ? localDay(String(v)) : "-" },
                { key: "issuingBank", header: "Issuing bank", render: v => String(v || "-") },
                { key: "bankAccount", header: "Our account", render: (_v, row) => (row as unknown as ChequeRow).bankAccount?.name || (row.receivedAs === "CASH" ? "Cash in hand" : "-") },
                { key: "type", header: "Type" },
                { key: "payeeName", header: "Payee" },
                { key: "amount", header: "Amount", render: (v) => formatCurrency(v as number) },
                { key: "chequeDate", header: "Cheque / planned date", render: (v) => formatDate(v as string) },
                { key: "status", header: "Status", render: (v) => <Badge variant={v === "CLEARED" ? "success" : v === "BOUNCED" ? "danger" : "warning"}>{v as string}</Badge> },
                { key: "id", header: "Actions", render: (v, row) => row.installmentId ? <span className="text-xs">{String(row.remarks)}</span> : (
                  <div className="flex items-center gap-2">
                    <button onClick={() => openEdit(row as unknown as ChequeRow)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600"><Pencil className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDelete(v as string)} className="p-1.5 rounded-lg bg-red-50 text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ) },
              ]}
            />
          )}
        </CardContent>
      </Card>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl mx-4">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">{editId ? "Edit Cheque" : "Add Cheque"}</h3>
              <button onClick={closeModal}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <label className="block text-sm">Issuing bank
                <BankNameInput value={form.issuingBank} onChange={e => setForm({ ...form, issuingBank: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" />
              </label>
              <label className="block text-sm">Cheque number<input required value={form.chequeNo} onChange={e => setForm({ ...form, chequeNo: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /></label>
              <select required value={form.bankAccountId} onChange={(e) => setForm({ ...form, bankAccountId: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                <option value="">Select bank account</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} - {account.accountNo}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                  <option value="ISSUED">ISSUED</option>
                  <option value="RECEIVED">RECEIVED</option>
                </select>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                  {["PENDING", "DEPOSITED", "CLEARED", "BOUNCED", "CANCELLED"].map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
                <input required placeholder="Payee Name" value={form.payeeName} onChange={(e) => setForm({ ...form, payeeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                <input required placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                <input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                <input type="date" value={form.chequeDate} onChange={(e) => setForm({ ...form, chequeDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                <input type="date" value={form.clearedDate} onChange={(e) => setForm({ ...form, clearedDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
                <input placeholder="Remarks" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={closeModal} className="px-4 py-2 text-sm border border-gray-200 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-amber-500 text-white rounded-lg">
                  {saving && <Loader2 className="w-3.5 h-3.5 inline animate-spin mr-2" />}{editId ? "Update Cheque" : "Create Cheque"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
