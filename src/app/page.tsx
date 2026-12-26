"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Building2, ChevronRight, CircleDollarSign, ClipboardCheck, FileText,
  Package, RefreshCw, ShoppingCart, TrendingDown, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MainLayout } from "@/components/layout/main-layout";
import { accountsApi, projectsApi, inventoryApi, realEstateApi } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/utils";
import styles from "./dashboard.module.css";

interface DashboardStats {
  totalProjects: number;
  runningProjects: number;
  completedProjects: number;
  totalBudget: number;
  totalIncome: number;
  totalExpense: number;
  totalProfit: number;
  accountsPayable: number;
  accountsReceivable: number;
  cashFlow: { month: string; inflow: number; outflow: number }[];
  lowStockItems: number;
  pendingRequisitions: number;
  pendingRFQ: number;
  pendingPurchaseOrders: number;
}

interface Project {
  id: string;
  name: string;
  location: string;
  status: string;
  budget: number;
  manager: string;
  totalUnits: number;
  soldUnits: number;
}

interface Voucher {
  id: string;
  voucherNo: string;
  type: string;
  amount: number;
  voucherDate: string;
  project?: { name: string };
  status: string;
}

interface Product {
  id: string;
  name: string;
  unit: string;
  stock: number;
  minStock: number;
}

interface PropertySummary {
  totalUnits: number;
  availableUnits: number;
  bookedUnits: number;
  soldUnits: number;
  totalSales: number;
  totalCollected: number;
  totalDue: number;
}

interface Overview {
  stats?: DashboardStats;
  property?: PropertySummary;
  projects?: Project[];
  planning?: number;
  approvals?: number;
  vouchers?: Voucher[];
  stock?: Product[];
}

const modules = [
  ["Project module", "/project-module"], ["Project team", "/directories"],
  ["Projects", "/projects"], ["Real estate", "/real-estate"],
  ["Accounts", "/accounts"], ["Inventory", "/inventory"],
  ["Billing", "/billing/period"], ["Assets", "/assets"],
  ["Reports", "/reports"], ["Users & roles", "/users"],
  ["Employees", "/hrm/employees"], ["Settings", "/settings"],
];

function money(value?: number) {
  return value == null ? "—" : formatCurrency(value);
}

function SectionTitle({ title, href }: { title: string; href: string }) {
  return <h2><Link href={href}>{title}<ArrowUpRight size={17} /></Link></h2>;
}

function PropertyChart({ property }: { property: PropertySummary }) {
  const { soldUnits, bookedUnits, availableUnits, totalUnits } = property;
  const other = totalUnits - soldUnits - bookedUnits - availableUnits;
  const segments = [
    { name: "Sold", count: soldUnits, color: "#1b87c7" },
    { name: "Booked", count: bookedUnits, color: "#a3d6ef" },
    { name: "Available", count: availableUnits, color: "#37ac4e" },
  ];
  if (other > 0) segments.push({ name: "Other", count: other, color: "#dce6eb" });
  let end = 0;
  const stops = segments.map(({ count, color }) => {
    const start = end;
    end += count * 100 / (totalUnits || 1);
    return `${color} ${start}% ${end}%`;
  });

  return (
    <>
      <div className={styles.units}>
        <div className={styles.ring} style={{ background: totalUnits ? `conic-gradient(${stops.join(",")})` : "#eaf0f4" }}>
          <div><strong>{totalUnits}</strong>Units</div>
        </div>
        <ul>
          {segments.map(({ name, count, color }) => (
            <li key={name}><i style={{ background: color }} />{name}<b>{count}</b></li>
          ))}
        </ul>
      </div>
      <div className={styles.sales}>
        <Link href="/real-estate/sales">Sales<b>{money(property.totalSales)}</b></Link>
        <Link href="/real-estate/collection-report">Collected<b>{money(property.totalCollected)}</b></Link>
        <Link href="/real-estate/collection-report">Due<b>{money(property.totalDue)}</b></Link>
      </div>
    </>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<Overview>({});
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    const next: Overview = {};
    Promise.allSettled([
      accountsApi.getDashboardSummary().then(r => { next.stats = r.data.data; }),
      realEstateApi.getSummary().then(r => { next.property = r.data.data; }),
      projectsApi.getAll({ status: "ACTIVE", limit: "5" }).then(r => { next.projects = r.data.data; }),
      projectsApi.getAll({ status: "PLANNING", limit: "1" }).then(r => { next.planning = r.data.total; }),
      accountsApi.getPendingApprovals().then(r => { next.approvals = r.data.data.length; }),
      accountsApi.getVouchers({ limit: "5" }).then(r => { next.vouchers = r.data.data.slice(0, 5); }),
      inventoryApi.getProducts({ lowStock: "true" }).then(r => { next.stock = r.data.data; }),
    ]).then(results => {
      if (!current) return;
      setData(next);
      setFailed(results.some(result => result.status === "rejected"));
      setLoading(false);
    });
    return () => { current = false; };
  }, [refresh]);

  const { stats, projects, property, vouchers, stock } = data;
  const margin = stats && stats.totalIncome > 0 ? (100 * stats.totalProfit / stats.totalIncome).toFixed(1) + "% margin" : null;
  const metrics = [
    { title: "Total budget", value: stats?.totalBudget, icon: Building2, href: "/projects", note: stats && `${stats.totalProjects} projects` },
    { title: "Total income", value: stats?.totalIncome, icon: TrendingUp, href: "/accounts/project-income", note: "Receivable", amount: stats?.accountsReceivable },
    { title: "Total expenses", value: stats?.totalExpense, icon: TrendingDown, href: "/accounts/project-expense", note: "Payable", amount: stats?.accountsPayable },
    { title: "Net profit", value: stats?.totalProfit, icon: CircleDollarSign, href: "/accounts/profit-loss", note: margin },
  ];
  const tasks = [
    { label: "Pending approvals", count: data.approvals, icon: ClipboardCheck, href: "/accounts/pending-approvals" },
    { label: "Material requisitions", count: stats?.pendingRequisitions, icon: FileText, href: "/inventory/requisition" },
    { label: "Pending RFQs", count: stats?.pendingRFQ, icon: FileText, href: "/inventory/rfq" },
    { label: "Open purchase orders", count: stats?.pendingPurchaseOrders, icon: ShoppingCart, href: "/inventory/purchase-orders" },
    { label: "Low-stock items", count: stats?.lowStockItems, icon: Package, href: "#stock" },
  ];
  const unavailable = loading ? "Loading..." : "Data unavailable";
  return (
    <MainLayout title="Dashboard">
      <div className={styles.dashboard} aria-busy={loading}>
        <div className={styles.toolbar}>
          <h2>Business overview</h2>
          <button disabled={loading} onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <Link href="/reports">Reports <ArrowUpRight size={16} /></Link>
        </div>
        {failed && <p role="alert">Some data could not be loaded. Refresh to try again.</p>}
        <div className={styles.metrics}>
          {metrics.map(({ title, value, icon: Icon, href, note, amount }) => (
            <Link key={title} href={href}>
              <span><Icon size={18} />{title}</span>
              <strong>{money(value)}</strong>
              <small>{note} {amount != null && money(amount)}</small>
            </Link>
          ))}
        </div>
        <div className={styles.columns}>
          <section>
            <SectionTitle title="Cash flow" href="/accounts/cash-flow" />
            <div className={styles.legend}><i />Installments received<i />Bills paid</div>
            <div className={styles.chart}>
              {stats?.cashFlow?.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.cashFlow} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#e4ecf2" strokeDasharray="4 4" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tickMargin={8} />
                    <YAxis axisLine={false} tickLine={false} tickFormatter={formatNumber} />
                    <Tooltip formatter={value => money(Number(value))} cursor={{ fill: "#f3f8fb" }} />
                    <Bar dataKey="inflow" name="Installments received" maxBarSize={26} fill="#1b87c7" radius={[4,4,0,0]} />
                    <Bar dataKey="outflow" name="Bills paid" maxBarSize={26} fill="#37ac4e" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p>{stats ? "No installment receipts or paid bills yet" : unavailable}</p>}
            </div>
          </section>
          <section>
            <SectionTitle title="Property sales" href="/real-estate" />
            {property ? <PropertyChart property={property} /> : <p>{unavailable}</p>}
          </section>
          <section>
            <SectionTitle title="Active projects" href="/projects" />
            <div className={styles.summary}>
              <span>{stats?.runningProjects ?? "—"} active</span>
              <span>{data.planning ?? "—"} planning</span>
              <span>{stats?.completedProjects ?? "—"} completed</span>
            </div>
            {projects?.length ? projects.map(project => (
              <Link className={styles.row} key={project.id} href={`/projects/${project.id}`}>
                <div>{project.name}<small>{[project.location, project.manager].filter(Boolean).join(" · ")}</small></div>
                <div>{money(project.budget)}<small>{project.soldUnits}/{project.totalUnits} units sold</small></div>
              </Link>
            )) : <p>{projects ? "No active projects" : unavailable}</p>}
          </section>
          <section>
            <h2>Needs attention</h2>
            {tasks.map(({ label, count, icon: Icon, href }) => (
              <Link className={styles.task} key={href} href={href}>
                <Icon size={17} />{label}<b>{count ?? "—"}</b><ChevronRight size={14} />
              </Link>
            ))}
          </section>
          <section>
            <SectionTitle title="Recent vouchers" href="/accounts/vouchers" />
            {vouchers?.length ? vouchers.map(v => (
              <div key={v.id} className={styles.row}>
                <div>{v.voucherNo}<small>{v.type} · {v.project?.name ?? "General"}</small></div>
                <div>{money(v.amount)}<small>{v.status}</small></div>
              </div>
            )) : <p>{vouchers ? "No vouchers yet" : unavailable}</p>}
          </section>
          <section id="stock">
            <SectionTitle title="Low stock" href="/inventory/products" />
            <div className={styles.stock}>
              {stock?.length ? stock.map(item => (
                <div className={styles.row} key={item.id}>
                  <div>{item.name}</div><div>{item.stock} {item.unit}<small>Minimum {item.minStock} {item.unit}</small></div>
                </div>
              )) : <p>{stock ? "All items meet minimum stock levels" : unavailable}</p>}
            </div>
          </section>
        </div>
        <section>
          <h2>All modules</h2>
          <div className={styles.modules}>
            {modules.map(([name, href]) => <Link key={href} href={href}>{name}<ChevronRight size={14} /></Link>)}
          </div>
        </section>
      </div>
    </MainLayout>
  );
}
