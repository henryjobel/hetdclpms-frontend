"use client";
import { useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { realEstateApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface Row { scheduleId: string; buyer: string; phone?: string; project?: string; flat: string; dueDate: string; amount: number; paidAmount: number; remaining: number; daysOverdue: number }

export default function OverdueInstallmentsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    realEstateApi.getOverdueInstallments()
      .then((r) => { setRows(r.data.data || []); setTotal(r.data.totalRemaining || 0); })
      .finally(() => setLoading(false));
  }, []);
  return (
    <MainLayout title="Overdue Installments" subtitle="Who has overdue installments and by how many days">
      <Card><CardHeader><CardTitle>Overdue Installments ({rows.length}) · Total {formatCurrency(total)}</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>
          : rows.length === 0 ? <p className="p-6 text-sm text-green-600">No overdue installments 🎉</p>
          : <table className="w-full text-sm"><thead><tr className="text-left text-gray-500 border-b">
              <th className="p-3">Buyer</th><th className="p-3">Phone</th><th className="p-3">Project</th><th className="p-3">Flat</th>
              <th className="p-3">Due Date</th><th className="p-3">Remaining</th><th className="p-3">Days Overdue</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.scheduleId} className="border-b bg-red-50/60">
                  <td className="p-3 font-medium">{r.buyer}</td><td className="p-3">{r.phone || "—"}</td>
                  <td className="p-3">{r.project || "—"}</td><td className="p-3">{r.flat}</td>
                  <td className="p-3">{new Date(r.dueDate).toLocaleDateString("en-GB")}</td>
                  <td className="p-3 text-red-700 font-medium">{formatCurrency(r.remaining)}</td>
                  <td className="p-3 text-red-700">{r.daysOverdue} days</td></tr>))}</tbody></table>}
        </CardContent></Card>
    </MainLayout>
  );
}
