"use client";
import BankNameInput from "@/components/bank-name-input";

import { useEffect, useState } from "react";
import { accountsApi } from "@/lib/api";
import { showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import { localDay } from "./payment-history";

type Cheque = { chequeNo: string; chequeDate: string; amount: string };
type Bank = { id: string; name: string; bankName: string; accountNo: string; type: string };
type Pending = { issuingBank?: string; installmentId: string; amount: number; status: string; chequeDate: string; chequeNo: string };
const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm";
const cents = (amount: string | number) => Math.round(Number(amount) * 100);

export default function InstallmentCheques({ planId, due, onSaved }: { planId: string; due: number; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Cheque[]>([]);
  const [total, setTotal] = useState("");
  const [count, setCount] = useState("1");
  const [interval, setIntervalDays] = useState("6");
  const [first, setFirst] = useState(localDay());
  const [received, setReceived] = useState(localDay());
  const [number, setNumber] = useState("");
  const [refresh, setRefresh] = useState(0);
  const available = cents(due) - pending.reduce((sum, r) => sum + cents(r.amount), 0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([accountsApi.getBankAccounts(), accountsApi.getCheques()]).then(([accounts, cheques]) => {
      if (!active) return;
      setBanks(accounts.data.data.filter((b: Bank) => b.type.toLowerCase() !== "cash"));
      setPending(cheques.data.data.filter((c: Pending) => c.installmentId === planId && ["PENDING", "DEPOSITED"].includes(c.status)));
    }).catch(() => { if (active) setError("Could not load cheque details. Refresh to retry."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, planId, refresh]);

  function generate() {
    const n = Number(count);
    const amount = cents(total);
    if (!Number.isInteger(n) || n < 1 || n > 100 || amount < n || amount > available ||
        !first || first < received || !Number.isInteger(+interval) || +interval < 1 || +interval > 3650) {
      setError("Check the amount, dates, count (1–100) and interval (1–3650 days).");
      return;
    }
    setError("");
    setRows(Array.from({ length: n }, (_, i) => ({
      chequeNo: /^\d+$/.test(number) ? String(BigInt(number) + BigInt(i)).padStart(number.length, "0") : i === 0 ? number : "",
      chequeDate: new Date(Date.parse(first) + i * Number(interval) * 86400000).toISOString().slice(0, 10),
      amount: String((Math.floor(amount / n) + (i < amount % n ? 1 : 0)) / 100),
    })));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !rows.length) return;
    const cheques = rows.map(r => ({ ...r, amount: Number(r.amount), chequeNo: r.chequeNo.trim() }));
    if (new Set(cheques.map(r => r.chequeNo)).size !== rows.length || cheques.some(r => !r.chequeNo)) {
      setError("Enter a unique number for every cheque."); return;
    }
    setSaving(true);
    try {
      await accountsApi.scheduleCheques(planId, {
        issuingBank: new FormData(event.currentTarget).get("issuingBank"),
        bankAccountId: new FormData(event.currentTarget).get("bank"), receivedDate: received, cheques,
      });
      showToast("Pending cheques saved. Manage clearance in Accounts / Cheques.", "success");
      setRows([]); setOpen(false); setNumber(""); setTotal("");
      onSaved();
    } catch (err) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error || "Could not save cheques");
    } finally { setSaving(false); }
  }
  const sum = rows.reduce((n, r) => n + cents(r.amount), 0);
  return <div className="my-3 text-sm">
    <button type="button" disabled={saving} onClick={() => setOpen(!open)} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 font-semibold text-brand-action">
      {open ? "Close cheque schedule" : "Receive cheques"}
    </button>
    <a href="/accounts/cheques" className="ml-3 text-xs text-brand-action underline">Cheque register</a>
    {open && <form onSubmit={save} className="mt-3 rounded-xl border bg-slate-50 p-4">
      <fieldset disabled={saving || loading} className="min-w-0 space-y-3">
        <p>Available after pending cheques <b>{formatCurrency(available / 100)}</b></p>
        {pending.map(r => <p key={r.chequeNo}>#{r.chequeNo} {r.issuingBank} · {localDay(r.chequeDate)} · {formatCurrency(r.amount)} · {r.status}</p>)}
        <p className="text-xs text-slate-600">Cleared cheques pay the oldest unpaid installments first.</p>
        <label className="block">Issuing bank
          <BankNameInput name="issuingBank" required className={field} />
        </label>
        <label className="block">Planned deposit account (optional)<select name="bank" className={field}>
          <option value="">Choose cash or bank at clearance</option>{banks.map(b => <option key={b.id} value={b.id}>{b.bankName} / {b.name} / {b.accountNo}</option>)}
        </select></label>
        {!banks.length && !loading && <p><a className="underline" target="_blank" rel="noreferrer" href="/accounts/bank-reconciliation">Add a bank account</a> then <button type="button" className="underline" onClick={() => setRefresh(v => v+1)}>refresh</button>.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onChange={() => setRows([])}>
          <label>Total amount (BDT)<input className={field} required type="number" min="0.01" max={available/100} step="0.01" value={total} onChange={e => setTotal(e.target.value)} /></label>
          <label>Cheque count<input className={field} required type="number" min="1" max="100" value={count} onChange={e => setCount(e.target.value)} /></label>
          <label>First cheque number<input className={field} maxLength={80} value={number} onChange={e => setNumber(e.target.value)} /></label>
          <label>Received on<input className={field} required type="date" max={localDay()} value={received} onChange={e => setReceived(e.target.value)} /></label>
          <label>First deposit date<input className={field} required type="date" min={received} value={first} onChange={e => setFirst(e.target.value)} /></label>
          <label>Interval (days)<input className={field} required type="number" min="1" max="3650" value={interval} onChange={e => setIntervalDays(e.target.value)} /></label>
        </div>
        <button type="button" onClick={generate} className="rounded-lg border bg-white px-3 py-2 font-semibold">Generate schedule</button>
        {rows.map((r,i) => <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(["chequeNo","chequeDate","amount"] as const).map(k => <label key={k} className="min-w-0 text-xs">
            {k === "chequeNo" ? "Cheque no." : k === "chequeDate" ? "Deposit date" : "Amount (BDT)"}
            <input required className={field} value={r[k]} {...(k === "amount" ? {type:"number", min:"0.01", step:"0.01"} : k === "chequeDate" ? {type:"date", min:received} : {maxLength:80})}
              onChange={e => setRows(rows.map((item,j) => i === j ? {...item,[k]:e.target.value} : item))} />
          </label>)}
        </div>)}
        {!!rows.length && <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{rows.length} cheques · {formatCurrency(sum/100)}</span>
          <button disabled={sum !== cents(total) || sum > available} className="rounded-lg bg-brand-action px-4 py-2 font-semibold text-white disabled:opacity-50">Save pending cheques</button>
          {sum !== cents(total) && <p className="w-full text-red-700">Amounts must add up to the total.</p>}
        </div>}
      </fieldset>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </form>}
  </div>;
}
