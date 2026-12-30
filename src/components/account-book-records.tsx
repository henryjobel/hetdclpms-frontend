"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, BookOpen, FileDown, Trash2 } from "lucide-react";
import { accountsApi } from "@/lib/api";
import { exportAccountBookToPdf } from "@/lib/export-utils";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

type Project = { id: string; name: string };
type Movement = {
  id: string; date: string | null; projectId: string | null; unitId?: string; category: string;
  direction: "in" | "out" | "transfer" | "record"; description: string; amount: number;
  voucherNo?: string; voucherId?: string; voucherType?: string; status?: string;
  cashIn?: number; cashOut?: number; bankIn?: number; bankOut?: number;
  debitAccounts?: string; creditAccounts?: string; debitAmount?: number; creditAmount?: number;
};
type Props = {
  projectId?: string; selectedProject?: string; revision?: number; onProjectChange?: (id: string) => void;
  onProjects?: (projects: Project[]) => void; onNewEntry: (type: "receipt" | "payment" | "contra") => void;
  onDeleteVoucher?: (id: string) => void;
};
const dhakaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" });
const round = (n: number) => Math.round(n * 100) / 100;
function monthRange(offset: number) {
  const now = dhakaDay.format(new Date());
  const [year, month] = now.split("-").map(Number);
  return [new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10),
    new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)];
}

function periodReport(movements: Movement[], start: string, end: string, all: boolean) {
  let balance = 0, cash = 0, bank = 0;
  let openingBalance = 0, openingCash = 0, openingBank = 0;
  const months = new Map<string, { received: number; payment: number; cash: number; bank: number }>();
  const sorted = [...movements].sort((a,b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.id.localeCompare(b.id));
  const rows = sorted.flatMap(v => {
    const date = v.date ? dhakaDay.format(new Date(v.date)) : "";
    if ((!date && !all) || (date && end && date > end)) return [];
    const received = v.direction === "in" ? v.amount : 0, payment = v.direction === "out" ? v.amount : 0;
    const cashIn = v.cashIn ?? 0, cashOut = v.cashOut ?? 0, bankIn = v.bankIn ?? 0, bankOut = v.bankOut ?? 0;
    balance = round(balance + received - payment);
    cash = round(cash + cashIn - cashOut);
    bank = round(bank + bankIn - bankOut);
    if (date && date < start) {
      openingBalance = balance; openingCash = cash; openingBank = bank;
      return [];
    }
    const month = date.slice(0, 7) || "Undated";
    const m = months.get(month) ?? { received: 0, payment: 0, cash: 0, bank: 0 };
    m.received = round(m.received + received); m.payment = round(m.payment + payment);
    m.cash = round(m.cash + cashIn - cashOut); m.bank = round(m.bank + bankIn - bankOut);
    months.set(month, m);
    const type = v.voucherType ?? (v.direction === "in" ? "RECEIPT" : v.direction === "out" ? "PAYMENT" : "CONTRA");
    return [{ ...v, type, voucherNo: v.voucherNo ?? "—", received, payment, balance, cashIn, cashOut, bankIn, bankOut,
      debitAmount: v.debitAmount ?? received, creditAmount: v.creditAmount ?? payment }];
  });
  if (start && end) {
    const cursor = new Date(start.slice(0,7) + "-01T00:00:00Z");
    while (cursor.toISOString().slice(0,7) <= end.slice(0,7)) {
      const key = cursor.toISOString().slice(0,7);
      if (!months.has(key)) months.set(key, { received: 0, payment: 0, cash: 0, bank: 0 });
      cursor.setUTCMonth(cursor.getUTCMonth()+1);
    }
  }
  let carry = openingBalance, carryCash = openingCash, carryBank = openingBank;
  const monthlySummary = [...months.keys()].sort().map(key => {
    const m = months.get(key)!;
    const opening = carry;
    carry = round(carry + m.received - m.payment); carryCash = round(carryCash + m.cash); carryBank = round(carryBank + m.bank);
    return { month: key === "Undated" ? key : new Date(key + "-15").toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
      openingBalance: opening, received: m.received, payment: m.payment, closingBalance: carry, cashClosing: carryCash, bankClosing: carryBank };
  });
  return { rows, openingBalance, openingCash, openingBank, closingBalance: balance, closingCash: cash, closingBank: bank, monthlySummary,
    periodReceived: round(rows.reduce((n,r) => n+r.received, 0)), periodPayment: round(rows.reduce((n,r) => n+r.payment, 0)) };
}

export default function AccountBookRecords({ projectId, revision, selectedProject, onProjectChange, onProjects, onNewEntry, onDeleteVoucher }: Props) {
  const [report, setReport] = useState<{ rows: Movement[]; projects: Project[] }>();
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [bookRangeMode, setBookRangeMode] = useState("month");
  const [bookStartDate, setBookStartDate] = useState(() => monthRange(0)[0]);
  const [bookEndDate, setBookEndDate] = useState(() => monthRange(0)[1]);
  useEffect(() => {
    let active = true;
    setError(false);
    setReport(undefined);
    accountsApi.getAccountBookMovements(projectId).then(({ data }) => {
      if (active) { setReport(data.data); onProjects?.(data.data.projects); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [projectId, revision, reload, onProjects]);
  const scoped = useMemo(() => (report?.rows ?? []).filter(r => !selectedProject || (r.projectId ?? "unassigned") === selectedProject), [report, selectedProject]);
  const dates = scoped.flatMap(r => r.date ? [dhakaDay.format(new Date(r.date))] : []).sort();
  const start = bookRangeMode === "all" ? dates[0] || monthRange(0)[0] : bookStartDate;
  const end = bookRangeMode === "all" ? dates.at(-1) || monthRange(0)[1] : bookEndDate;
  const accountBookPeriod = useMemo(() => periodReport(scoped, start, end, bookRangeMode === "all"), [scoped, start, end, bookRangeMode]);
  const accountBookRows = accountBookPeriod.rows;
  const undated = scoped.filter(row => !row.date).length;
  const names = new Map(report?.projects.map(p => [p.id,p.name]));
  function applyBookRange(mode: string) {
    setBookRangeMode(mode);
    if (mode === "custom" || mode === "all") { setBookStartDate(start); setBookEndDate(end); return; }
    const range = monthRange(mode === "3months" ? -2 : 0);
    setBookStartDate(range[0]); setBookEndDate(range[1]);
  }
  function downloadAccountBookPdf() {
    const p = accountBookPeriod;
    exportAccountBookToPdf({ filename: "account-book.pdf", organization: names.get(projectId || selectedProject || "") || "General Account Book",
      month: formatDate(start) + " - " + formatDate(end), summary: { opening: p.openingBalance, received: p.periodReceived,
        payment: p.periodPayment, closing: p.closingBalance, cashClosing: p.closingCash, bankClosing: p.closingBank },
      rows: p.rows.map(r => ({ date: r.date ? formatDate(r.date) : "Undated", voucherNo: r.voucherNo, particulars: r.category + " · " + r.description,
        party: r.debitAccounts || r.creditAccounts || names.get(r.projectId || "") || "—", cashIn: r.cashIn, cashOut: r.cashOut,
        bankIn: r.bankIn, bankOut: r.bankOut, totalIn: r.received, totalOut: r.payment })) });
  }
  if (error) return <p role="alert">Could not load the account book. <button className="underline" onClick={() => setReload(n => n+1)}>Retry</button></p>;
  if (!report) return <p className="p-4">Loading account book…</p>;
  return (
        <div className="space-y-4">
          {onProjectChange && <label className="flex items-center gap-2 text-sm">Project
            <select value={selectedProject} onChange={e => onProjectChange(e.target.value)} className="rounded-lg border bg-white px-3 py-2">
              <option value="">All projects</option><option value="unassigned">No project assigned</option>
              {report.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">Opening Balance</p>
                <BookOpen className="w-4 h-4 text-slate-600" />
              </div>
              <p className={cn("text-xl font-bold mt-1", accountBookPeriod.openingBalance >= 0 ? "text-slate-900" : "text-red-700")}>{formatCurrency(accountBookPeriod.openingBalance)}</p>
              <p className="text-[11px] text-slate-600 mt-0.5">Carried from previous period</p>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-green-700">Period Received</p>
                <ArrowDownLeft className="w-4 h-4 text-green-600" />
              </div>
              <p className="text-xl font-bold text-green-900 mt-1">{formatCurrency(accountBookPeriod.periodReceived)}</p>
              <p className="text-[11px] text-green-600 mt-0.5">Selected date range</p>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-red-700">Period Payment</p>
                <ArrowUpRight className="w-4 h-4 text-red-600" />
              </div>
              <p className="text-xl font-bold text-red-900 mt-1">{formatCurrency(accountBookPeriod.periodPayment)}</p>
              <p className="text-[11px] text-red-600 mt-0.5">Selected date range</p>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-blue-700">Closing Balance</p>
                <BookOpen className="w-4 h-4 text-blue-600" />
              </div>
              <p className={cn("text-xl font-bold mt-1", accountBookPeriod.closingBalance >= 0 ? "text-blue-900" : "text-red-700")}>
                {formatCurrency(accountBookPeriod.closingBalance)}
              </p>
              <p className="text-[11px] text-blue-600 mt-0.5">Will carry to next period</p>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
            <div>
              <h2 className="text-sm font-semibold text-gray-800">{projectId ? "Project Account Book" : "General Account Book"}</h2>
              <p className="text-xs text-gray-500">Opening balance, selected period movement, and closing carry-forward.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-gray-200 overflow-hidden">
                {[
                  ["month", "1 Month"],
                  ["3months", "3 Months"],
                  ["all", "All"],
                  ["custom", "Custom"],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => applyBookRange(mode)}
                    className={cn(
                      "px-3 py-1.5 text-xs font-semibold border-r border-gray-200 last:border-r-0",
                      bookRangeMode === mode ? "bg-gray-900 text-white" : "bg-white text-gray-600 hover:bg-gray-50"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                type="date"
                value={start} max={end}
                onChange={(e) => { setBookRangeMode("custom"); setBookEndDate(end); setBookStartDate(e.target.value || start); }}
                className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg"
              />
              <input
                type="date"
                value={end} min={start}
                onChange={(e) => { setBookRangeMode("custom"); setBookStartDate(start); setBookEndDate(e.target.value || end); }}
                className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg"
              />
              <button
                type="button"
                onClick={downloadAccountBookPdf}
                disabled={accountBookRows.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm"
                title="Download the selected account book period as PDF"
              >
                <FileDown className="w-4 h-4" /> Download PDF
              </button>
              <button
                onClick={() => onNewEntry("receipt")}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-lg shadow-sm"
              >
                <ArrowDownLeft className="w-4 h-4" /> Add Received
              </button>
              <button
                onClick={() => onNewEntry("payment")}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-[#126da0] hover:bg-[#105c86] text-white text-xs font-bold rounded-lg shadow-sm"
              >
                <ArrowUpRight className="w-4 h-4" /> Add Expense
              </button>
              <button
                onClick={() => onNewEntry("contra")}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold rounded-lg shadow-sm"
              >
                <BookOpen className="w-4 h-4" /> Contra Entry
              </button>
            </div>
          </div>

          {undated > 0 && bookRangeMode !== "all" && (
            <button onClick={() => applyBookRange("all")} className="text-xs text-brand-action underline">
              Show all dates to include {undated} undated {undated === 1 ? "entry" : "entries"}
            </button>
          )}
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
            <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[1480px] border-collapse text-xs [&_tr]:divide-x [&_tr]:divide-slate-300 [&_td]:px-2.5 [&_td.text-right]:whitespace-nowrap">
              <thead>
                <tr className="bg-[#eaf2f6] text-slate-700">
                  <th className="w-[82px] px-2.5 py-3 text-left font-semibold">DATE</th>
                  <th className="w-[140px] px-2.5 py-3 text-left font-semibold">VOUCHER NO</th>
                  <th className="w-[78px] px-2.5 py-3 text-left font-semibold">TYPE</th>
                  <th className="w-[200px] px-2.5 py-3 text-left font-semibold">PARTICULARS</th>
                  <th className="w-[78px] px-2.5 py-3 text-right font-semibold">CASH +</th>
                  <th className="w-[78px] px-2.5 py-3 text-right font-semibold">CASH -</th>
                  <th className="w-[78px] px-2.5 py-3 text-right font-semibold">BANK +</th>
                  <th className="w-[78px] px-2.5 py-3 text-right font-semibold">BANK -</th>
                  <th className="w-[170px] px-2.5 py-3 text-left font-semibold">DEBIT ACCOUNT</th>
                  <th className="w-[170px] px-2.5 py-3 text-left font-semibold">CREDIT ACCOUNT</th>
                  <th className="w-[86px] px-2.5 py-3 text-right font-semibold">DEBIT</th>
                  <th className="w-[86px] px-2.5 py-3 text-right font-semibold">CREDIT</th>
                  <th className="w-[92px] px-2.5 py-3 text-right font-semibold">BALANCE</th>
                  <th className="w-[110px] px-2.5 py-3 text-center font-semibold">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                <tr className="bg-slate-50 font-semibold text-slate-800">
                  <td className="px-4 py-2.5">{formatDate(start)}</td>
                  <td className="px-4 py-2.5">-</td>
                  <td className="px-4 py-2.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">OPENING</span>
                  </td>
                  <td className="px-4 py-2.5">Balance brought forward</td>
                  <td className="px-4 py-2.5 text-right">{accountBookPeriod.openingCash > 0 ? formatCurrency(accountBookPeriod.openingCash) : "-"}</td>
                  <td className="px-4 py-2.5 text-right">{accountBookPeriod.openingCash < 0 ? formatCurrency(Math.abs(accountBookPeriod.openingCash)) : "-"}</td>
                  <td className="px-4 py-2.5 text-right">{accountBookPeriod.openingBank > 0 ? formatCurrency(accountBookPeriod.openingBank) : "-"}</td>
                  <td className="px-4 py-2.5 text-right">{accountBookPeriod.openingBank < 0 ? formatCurrency(Math.abs(accountBookPeriod.openingBank)) : "-"}</td>
                  <td className="px-4 py-2.5">-</td>
                  <td className="px-4 py-2.5">-</td>
                  <td className="px-4 py-2.5 text-right">-</td>
                  <td className="px-4 py-2.5 text-right">-</td>
                  <td className={cn("px-4 py-2.5 text-right font-extrabold", accountBookPeriod.openingBalance >= 0 ? "text-slate-900" : "text-red-700")}>
                    {formatCurrency(accountBookPeriod.openingBalance)}
                  </td>
                  <td className="px-4 py-2.5 text-center">-</td>
                </tr>
                {accountBookRows.length === 0 && (
                  <tr>
                    <td colSpan={14} className="text-center py-12 text-gray-400">
                      No transactions found in this selected period.
                    </td>
                  </tr>
                )}
                {accountBookRows.map((v) => (
                  <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-2.5 text-gray-600">{v.date ? formatDate(v.date) : "Undated"}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-gray-800">{v.voucherNo}</td>
                    <td className="px-4 py-2.5">
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-semibold border",
                        v.type === "CONTRA" ? "bg-blue-50 text-blue-700 border-blue-200" : v.type === "RECEIPT" ? "bg-green-50 text-green-700 border-green-200" : "bg-red-50 text-red-700 border-red-200"
                      )}>
                        {v.type}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-gray-800" title={v.description}>
                      <span className="block max-w-[240px] truncate">{v.description || "-"}</span>
                      <span className="block text-[10px] text-slate-500">{[v.category, !projectId && names.get(v.projectId || ""), v.status].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-green-700">
                      {v.cashIn ? formatCurrency(v.cashIn) : "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-red-600">
                      {v.cashOut ? formatCurrency(v.cashOut) : "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-green-700">
                      {v.bankIn ? formatCurrency(v.bankIn) : "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-red-600">
                      {v.bankOut ? formatCurrency(v.bankOut) : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-gray-700" title={v.debitAccounts}>
                      <span className="block max-w-[200px] truncate">{v.debitAccounts || "-"}</span>
                    </td>
                    <td className="px-3 py-2.5 text-gray-700" title={v.creditAccounts}>
                      <span className="block max-w-[200px] truncate">{v.creditAccounts || "-"}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-blue-700">
                      {v.debitAmount ? formatCurrency(v.debitAmount) : "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-amber-700">
                      {v.creditAmount ? formatCurrency(v.creditAmount) : "-"}
                    </td>
                    <td className={cn("px-4 py-2.5 text-right font-extrabold", v.balance >= 0 ? "text-gray-900" : "text-red-700")}>
                      {formatCurrency(v.balance)}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {onDeleteVoucher && v.voucherId && !v.voucherId.startsWith("book-") ? <button
                          onClick={() => onDeleteVoucher?.(v.voucherId!)}
                          className="p-1 text-red-500 hover:bg-red-50 rounded"
                          title="Delete Voucher"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button> : v.unitId ? <Link href={'/real-estate/units/' + v.unitId} className="text-brand-action underline">View flat</Link> : "?"}
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="bg-blue-50 font-bold text-blue-900 border-t border-blue-200">
                  <td className="px-4 py-3">{formatDate(end)}</td>
                  <td className="px-4 py-3">-</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200">CLOSING</span>
                  </td>
                  <td className="px-4 py-3">Balance carried forward</td>
                  <td className="px-4 py-3 text-right">{accountBookPeriod.closingCash > 0 ? formatCurrency(accountBookPeriod.closingCash) : "-"}</td>
                  <td className="px-4 py-3 text-right">{accountBookPeriod.closingCash < 0 ? formatCurrency(Math.abs(accountBookPeriod.closingCash)) : "-"}</td>
                  <td className="px-4 py-3 text-right">{accountBookPeriod.closingBank > 0 ? formatCurrency(accountBookPeriod.closingBank) : "-"}</td>
                  <td className="px-4 py-3 text-right">{accountBookPeriod.closingBank < 0 ? formatCurrency(Math.abs(accountBookPeriod.closingBank)) : "-"}</td>
                  <td className="px-4 py-3">-</td>
                  <td className="px-4 py-3">-</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(accountBookPeriod.periodReceived)}</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(accountBookPeriod.periodPayment)}</td>
                  <td className={cn("px-4 py-3 text-right font-extrabold", accountBookPeriod.closingBalance >= 0 ? "text-blue-900" : "text-red-700")}>
                    {formatCurrency(accountBookPeriod.closingBalance)}
                  </td>
                  <td className="px-4 py-3 text-center">-</td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-100 overflow-x-auto shadow-sm">
            <div className="px-4 py-3 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-800">Monthly Carry Summary</h3>
              <p className="text-xs text-gray-500">Each month closes and carries forward to the next month.</p>
            </div>
            <table className="w-full border-collapse text-xs [&_tr]:divide-x [&_tr]:divide-slate-300">
              <thead>
                <tr className="bg-[#eaf2f6] text-slate-700">
                  <th className="px-4 py-3 text-left font-semibold">MONTH</th>
                  <th className="px-4 py-3 text-right font-semibold">OPENING</th>
                  <th className="px-4 py-3 text-right font-semibold">RECEIVED</th>
                  <th className="px-4 py-3 text-right font-semibold">PAYMENT</th>
                  <th className="px-4 py-3 text-right font-semibold">CLOSING</th>
                  <th className="px-4 py-3 text-right font-semibold">CASH CLOSING</th>
                  <th className="px-4 py-3 text-right font-semibold">BANK CLOSING</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                {accountBookPeriod.monthlySummary.map((month) => (
                  <tr key={month.month} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-gray-800">{month.month}</td>
                    <td className="px-4 py-2.5 text-right">{formatCurrency(month.openingBalance)}</td>
                    <td className="px-4 py-2.5 text-right text-green-700 font-semibold">{formatCurrency(month.received)}</td>
                    <td className="px-4 py-2.5 text-right text-red-600 font-semibold">{formatCurrency(month.payment)}</td>
                    <td className={cn("px-4 py-2.5 text-right font-extrabold", month.closingBalance >= 0 ? "text-gray-900" : "text-red-700")}>
                      {formatCurrency(month.closingBalance)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{formatCurrency(month.cashClosing)}</td>
                    <td className="px-4 py-2.5 text-right">{formatCurrency(month.bankClosing)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
  );
}
