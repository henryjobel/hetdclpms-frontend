"use client";
import { useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import AccountBookRecords from "@/components/account-book-records";
import { accountsApi } from "@/lib/api";
import { showToast } from "@/lib/feedback";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Loader2, X } from "lucide-react";

interface BankAccount {
  id: string;
  name: string;
  bankName: string;
  accountNo: string;
  type: string;
  balance: number;
}

const defaultForm = {
  entryType: "receipt",
  projectId: "",
  accountId: "",
  toAccountId: "",
  amount: "",
  transDate: "",
  description: "",
};

export default function AccountBookPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [requestId, setRequestId] = useState("");
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [project, setProject] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!showModal) return;
    accountsApi.getBankAccounts().then(r => setAccounts(r.data.data || []))
      .catch(() => showToast("Could not load cash and bank accounts", "error"));
  }, [showModal]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(form.amount || 0);
    if (amount <= 0) return;

    setSaving(true);
    try {
      const transDate = form.transDate ? new Date(form.transDate).toISOString() : undefined;
      const description = form.description || (
        form.entryType === "receipt"
          ? "Payment received"
          : form.entryType === "payment"
            ? "Payment made"
            : "Contra entry"
      );

      await accountsApi.createAccountBookEntry({
        requestId, type: form.entryType.toUpperCase(),
        accountId: form.accountId, toAccountId: form.toAccountId || undefined,
        projectId: form.projectId || undefined, amount, transDate, description,
      });
      setRevision(v => v + 1);
      setShowModal(false);
      setForm(defaultForm);
      showToast("Transaction saved", "success");
    } catch (err) {
      showToast((err as { response?: { data?: { error?: string } } }).response?.data?.error || "Could not save entry. Retry to confirm.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <MainLayout title="Account Book" subtitle="Collections and payments across your projects">
      <AccountBookRecords revision={revision} selectedProject={project} onProjectChange={setProject} onProjects={setProjects}
        onNewEntry={entryType => {
          setRequestId(crypto.randomUUID());
          setForm({ ...defaultForm, entryType, projectId: project === "unassigned" ? "" : project });
          setShowModal(true);
        }} />

      {showModal && (
        <div role="dialog" aria-modal="true" aria-label="New transaction" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-y-auto max-h-[92dvh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">New transaction</h3>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["receipt", "Money in", ArrowDownLeft],
                  ["payment", "Money out", ArrowUpRight],
                  ["contra", "Contra Entry", ArrowLeftRight],
                ].map(([value, label, Icon]) => {
                  const ActiveIcon = Icon as typeof ArrowDownLeft;
                  return (
                    <button
                      key={String(value)}
                      type="button"
                      onClick={() => setForm({ ...form, entryType: String(value), toAccountId: "" })}
                      className={`flex items-center justify-center gap-2 px-3 py-2 text-sm rounded-lg border ${form.entryType === value ? "border-amber-500 bg-amber-50 text-amber-800" : "border-gray-200 text-gray-600"}`}
                    >
                      <ActiveIcon className="w-4 h-4" /> {String(label)}
                    </button>
                  );
                })}
              </div>

              <label className="block text-sm">Project
                <select value={form.projectId} onChange={e => setForm({ ...form, projectId: e.target.value })} className="mt-1 w-full rounded-lg border p-2">
                  <option value="">No project assigned</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <select required value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                <option value="">{form.entryType === "contra" ? "Transfer from" : "Select cash or bank account"}</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>{account.name} - {account.accountNo}</option>
                ))}
              </select>

              {form.entryType === "contra" && (
                <select required value={form.toAccountId} onChange={(event) => setForm({ ...form, toAccountId: event.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                  <option value="">Transfer to</option>
                  {accounts.filter((account) => account.id !== form.accountId).map((account) => (
                    <option key={account.id} value={account.id}>{account.name} - {account.accountNo}</option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  placeholder="Amount in BDT"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg"
                />
                <input type="date" value={form.transDate} onChange={(event) => setForm({ ...form, transDate: event.target.value })} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />
              </div>

              <input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Description" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg" />

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-teal-800 text-white rounded-lg">
                  {saving && <Loader2 className="w-3.5 h-3.5 inline animate-spin mr-2" />}Save transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
