import { formatCurrency } from "@/lib/utils";

const calendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
});

export function localDay(date: string | Date = new Date()) {
  return calendar.format(new Date(date));
}

export function installmentDaysLate(due: string, remaining: number) {
  if (!due || remaining <= 0) return 0;
  return Math.max(0, (Date.parse(localDay()) - Date.parse(localDay(due))) / 86400000);
}

export function paymentTiming(received: string, due: string) {
  const days = Math.round((Date.parse(localDay(due)) - Date.parse(localDay(received))) / 86400000);
  if (!days) return "On time";
  return Math.abs(days) + (Math.abs(days) === 1 ? " day " : " days ") + (days > 0 ? "early" : "late");
}

interface Payment {
  amount: number;
  paidDate?: string;
  legacy?: boolean;
  method?: string;
  chequeNo?: string;
}
interface Schedule {
  dueDate: string;
  paidDate?: string;
  paidAmount: number;
  receipts?: Payment[];
}

function payments(row: Schedule): Payment[] {
  if (row.receipts?.length) return row.receipts;
  return row.paidAmount > 0 ? [{ amount: row.paidAmount, paidDate: row.paidDate, legacy: true }] : [];
}

export function hasAdvance(row: Schedule) {
  return payments(row).some(p => p.paidDate && localDay(p.paidDate) < localDay(row.dueDate));
}

export function PaymentHistory({ row, earlyOnly = false }: { row: Schedule; earlyOnly?: boolean }) {
  const entries = payments(row).filter(entry =>
    !earlyOnly || (entry.paidDate && localDay(entry.paidDate) < localDay(row.dueDate)));
  if (!entries.length) return <>—</>;
  return (
    <div className="min-w-32 space-y-2 text-xs normal-case">
      {entries.map((entry, index) => (
        <div key={index} className="space-y-0.5">
          <div className="font-semibold text-slate-800">{formatCurrency(entry.amount)}</div>
          {entry.method && <div>{entry.chequeNo ? "Cheque #" + entry.chequeNo + (entry.method === "CASH" ? " / Cash" : " / Bank") : entry.method}</div>}
          {entry.legacy && <div className="text-slate-500">Previous total</div>}
          {entry.paidDate ? (
            <>
              <div className="text-slate-600">
                {entry.method && <div>{entry.chequeNo ? "Cheque #" + entry.chequeNo + (entry.method === "CASH" ? " / Cash" : " / Bank") : entry.method}</div>}
          {entry.legacy && "Last paid "}
                {new Date(entry.paidDate).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" })}
              </div>
              <span className={localDay(entry.paidDate) < localDay(row.dueDate)
                ? "inline-block rounded-md bg-green-50 px-2 py-1 font-semibold text-green-800"
                : "text-slate-600"}>
                {paymentTiming(entry.paidDate, row.dueDate)}
              </span>
            </>
          ) : <span>Date unavailable</span>}
        </div>
      ))}
    </div>
  );
}

interface AdjustedInstallment {
  amount: number;
  carriedIn?: number;
  carriedOut?: number;
  carriedToDate?: string;
}

export function ScheduleAmount({ row }: { row: AdjustedInstallment }) {
  const { amount, carriedIn = 0, carriedOut = 0, carriedToDate } = row;
  if (!carriedIn && !carriedOut) return <>{formatCurrency(amount)}</>;
  return (
    <div className="min-w-40 space-y-1 rounded-lg bg-blue-50 p-2 text-xs tabular-nums">
      <p className="text-slate-600">Regular {formatCurrency(amount - carriedIn + carriedOut)}</p>
      {carriedIn > 0 && <p className="text-brand-action">+ {formatCurrency(carriedIn)} carried forward</p>}
      {carriedOut > 0 && <p className="text-brand-action">− {formatCurrency(carriedOut)} moved
        {carriedToDate && " to " + new Date(carriedToDate).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" })}</p>}
      <p className="border-t border-blue-200 pt-1 font-semibold text-brand-ink">Adjusted total {formatCurrency(amount)}</p>
    </div>
  );
}
