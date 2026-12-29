"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { realEstateApi } from "@/lib/api";
import { showToast } from "@/lib/feedback";
import { formatCurrency } from "@/lib/utils";
import { localDay } from "./payment-history";

type Contact = { id: string; customerName: string; customerPhone?: string; customerAddress?: string };
type Payment = {
  dueDate: string; amount: number; label?: string; paidAmount: number;
  carriedIn?: number; carriedOut?: number;
};
type Props = {
  unitId: string; projectId: string; listPrice: number;
  sale?: Contact & { saleAmount: number; downPayment: number; paidAmount: number; saleDate: string; updatedAt: string };
  booking?: Contact & { bookingAmount: number };
  rows: Payment[]; planVersion: string | null;
  saving: boolean; setSaving: (v: boolean) => void; onSaved: () => void; onCancel: () => void;
};

const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 font-normal text-slate-900 focus:border-[#1b87c7]";
const cents = (amount: string | number) => Math.round(Number(amount) * 100);
const money = (n: number) => formatCurrency(n / 100);
const locked = (row: Payment) => !!(row.paidAmount || row.carriedIn || row.carriedOut);

function addMonths(day: string, months: number) {
  const date = new Date(day);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0));
  last.setUTCDate(Math.min(last.getUTCDate(), date.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

export default function FlatSaleEditor({ unitId, projectId, listPrice, sale, booking, rows,
  planVersion, saving, setSaving, onSaved, onCancel }: Props) {
  const [price, setPrice] = useState(String(sale?.saleAmount ?? listPrice));
  const [down, setDown] = useState(String(sale?.downPayment ?? booking?.bookingAmount ?? 0));
  const [day, setDay] = useState(localDay(sale?.saleDate || new Date()));
  const [items, setItems] = useState(() => rows.filter(r => !locked(r)).map(r => ({
    label: r.label ?? "", dueDate: localDay(r.dueDate), amount: String(r.amount),
  })));
  const [first, setFirst] = useState(items[0]?.dueDate ?? addMonths(day, 1));
  const [count, setCount] = useState(String(items.length || 12));
  const [error, setError] = useState("");
  const fixed = rows.filter(locked);
  const limit = 360 - fixed.length;
  const collected = sale ? cents(sale.paidAmount) - cents(sale.downPayment) : 0;
  const due = cents(price) - cents(down) - collected;
  const fixedDue = fixed.reduce((sum, r) => sum + cents(r.amount) - cents(r.paidAmount), 0);
  const target = due - fixedDue;
  const gap = target - items.reduce((sum, r) => sum + cents(r.amount), 0);
  const canSplit = first && first >= day && Number.isInteger(+count) && +count > 0 && +count <= limit && target >= +count;
  const valid = target >= 0 && gap === 0 && +price > 0 && down !== "" && items.every(r => +r.amount > 0 && r.dueDate >= day);

  function split() {
    if (!canSplit) return;
    const base = Math.floor(target / +count);
    setItems(Array.from({ length: +count }, (_, i) => ({
      label: "Installment " + (fixed.length + i + 1), dueDate: addMonths(first, i),
      amount: String((base + (i < target % +count ? 1 : 0)) / 100),
    })));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || saving) return;
    const inputs = new FormData(event.currentTarget);
    const terms = { saleAmount: +price, downPayment: +down, saleDate: day,
      installments: items.map(r => ({ ...r, amount: +r.amount })) };
    setSaving(true);
    setError("");
    try {
      if (sale) {
        await realEstateApi.updateSalePlan(sale.id, { ...terms, saleVersion: sale.updatedAt, planVersion });
      } else {
        await realEstateApi.createSale({ ...terms, projectId, unitId, bookingId: booking?.id,
          customerName: inputs.get("name"), customerPhone: inputs.get("phone"),
          customerAddress: inputs.get("address"), paidAmount: +down });
      }
      showToast(sale ? "Sale and schedule updated" : "Sale recorded", "success");
      onSaved();
    } catch (err) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error || "Could not save sale");
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={save}>
      <fieldset disabled={saving} className="min-w-0 space-y-4 text-sm font-medium text-slate-700">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-bold text-brand-ink">{sale ? sale.customerName : "Buyer details"}</h4>
          <button type="button" onClick={onCancel} className="text-brand-action">Back to details</button>
        </div>
        {!sale && <div className="grid gap-3 sm:grid-cols-2">
          <label>Customer name<input name="name" required pattern=".*\S.*" maxLength={200} defaultValue={booking?.customerName} className={field}/></label>
          <label>Phone number<input type="tel" name="phone" required pattern=".*\S.*" maxLength={50} defaultValue={booking?.customerPhone} className={field}/></label>
          <label className="sm:col-span-2">Address<input name="address" required pattern=".*\S.*" maxLength={500} defaultValue={booking?.customerAddress} className={field}/></label>
        </div>}
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Sale date<input required type="date" max={localDay()} value={day} onChange={e => setDay(e.target.value)} className={field}/></label>
          <label>Sale price (BDT)<input required type="number" min="0.01" step="0.01" value={price} onChange={e => setPrice(e.target.value)} className={field}/></label>
          <label>Down payment (BDT)<input required type="number" min={sale ? 0 : booking?.bookingAmount ?? 0} step="0.01" value={down} onChange={e => setDown(e.target.value)} className={field}/></label>
        </div>
        {!sale && booking && <p>Include the booking payment of {formatCurrency(booking.bookingAmount)} in the down payment.</p>}
        <div className="flex flex-wrap justify-between gap-3 rounded-xl bg-brand-ink p-4 text-white tabular-nums">
          <div>Paid after down payment<strong className="block text-lg">{money(collected)}</strong></div>
          <div>Balance due<strong className="block text-lg">{money(due)}</strong></div>
          <div>To schedule<strong className="block text-lg">{money(target)}</strong></div>
        </div>
        {fixed.length > 0 && <details className="text-xs">
          <summary className="cursor-pointer">{fixed.length} installments with payments or transfers are locked. Balance included above: {money(fixedDue)}</summary>
          {fixed.map((r,i) => <p key={i} className="mt-2">{localDay(r.dueDate)} / {r.label} / {formatCurrency(r.paidAmount)} paid of {formatCurrency(r.amount)}</p>)}
        </details>}
        {(target > 0 || items.length > 0) && <>
          <div className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
            <label className="w-36">{fixed.length ? "Unpaid installments" : "Total installments"}<input type="number" value={count} onChange={e => setCount(e.target.value)} className={field}/></label>
            <label className="min-w-0 flex-1 basis-40">First due date<input type="date" value={first} onChange={e => setFirst(e.target.value)} className={field}/></label>
            <button type="button" disabled={!canSplit} onClick={split} className="rounded-lg bg-blue-50 px-3 py-2.5 font-semibold text-brand-action disabled:opacity-40">{items.length ? "Replace unpaid rows equally" : "Split equally"}</button>
          </div>
          {items.map((row, i) => <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            {(["label", "dueDate", "amount"] as const).map(key => (
              <label key={key} className={key === "label" ? "col-span-3 min-w-0 sm:col-span-1" : "min-w-0"}>
                <span className={i ? "text-xs sm:sr-only" : "text-xs"}>{key === "label" ? "Milestone" : key === "amount" ? "Amount (BDT)" : "Due date"}</span>
                <input className={field} value={row[key]} required={key !== "label"}
                  {...(key === "amount" ? { type: "number", min: "0.01", step: "0.01" } : key === "dueDate" ? { type: "date", min: day } : { maxLength: 200 })}
                  onChange={e => setItems(items.map((r,j) => j === i ? { ...r, [key]: e.target.value } : r))}/>
              </label>
            ))}
            <button type="button" aria-label={"Remove installment " + (i+1)} onClick={() => setItems(items.filter((_,j) => j !== i))} className="p-2.5 text-slate-500 hover:text-red-600"><Trash2 size={16}/></button>
          </div>)}
          {items.length < limit && target > 0 && <button type="button" className="flex items-center gap-1 text-brand-action" onClick={() => setItems([...items, {
            label: "", amount: gap > 0 ? String(gap/100) : "", dueDate: items.length ? addMonths(items.at(-1)?.dueDate || day || localDay(), 1) : first,
          }])}><Plus size={16}/> Add installment</button>}
        </>}
        <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white py-3">
          <p aria-live="polite" className={gap || target < 0 ? "mr-auto text-amber-800" : "mr-auto text-green-700"}>
            {target < 0 ? "Price must cover payments and locked balances." : gap > 0 ? money(gap) + " left to schedule" : gap < 0 ? money(-gap) + " over balance" : due ? "Balance fully scheduled" : "Fully paid"}
          </p>
          <button type="button" onClick={onCancel}>Cancel</button>
          <button disabled={!valid} className="rounded-lg bg-brand-action px-4 py-2 font-semibold text-white disabled:opacity-40">{saving ? "Saving..." : sale ? "Save changes" : "Confirm sale"}</button>
          {error && <p role="alert" className="w-full text-red-700">{error}</p>}
        </div>
      </fieldset>
    </form>
  );
}
