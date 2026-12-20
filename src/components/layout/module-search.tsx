"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

const LINKS = [
  { label: "Add Project / New Project", href: "/projects?new=1", group: "Projects" },
  { label: "All Projects", href: "/projects", group: "Projects" },
  { label: "Project Module", href: "/project-module", group: "Projects" },
  { label: "Dashboard", href: "/", group: "Home" },
  { label: "Units & Flats", href: "/real-estate/units", group: "Real Estate" },
  { label: "Bookings", href: "/real-estate/bookings", group: "Real Estate" },
  { label: "Sales", href: "/real-estate/sales", group: "Real Estate" },
  { label: "Vouchers", href: "/accounts/vouchers", group: "Accounts" },
  { label: "Collect Installment", href: "/accounts/installments", group: "Accounts" },
  { label: "Create Bill / Period Billing", href: "/billing/period", group: "Billing" },
  { label: "Inventory / Stock", href: "/inventory", group: "Inventory" },
  { label: "Assets", href: "/assets", group: "Assets" },
  { label: "Reports", href: "/reports", group: "Reports" },
  { label: "Users", href: "/users", group: "Users & Roles" },
  { label: "Employees", href: "/hrm/employees", group: "HRM" },
  { label: "Settings", href: "/settings", group: "Settings" },
];

export function ModuleSearch() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const results = q
    ? LINKS.filter((item) => q.split(/\s+/).every((t) => `${item.group} ${item.label}`.toLowerCase().includes(t))).slice(0, 8)
    : [];
  return (
    <div className="relative hidden md:block">
      <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) { router.push(results[0].href); setSearch(""); }
          if (e.key === "Escape") setSearch("");
        }}
        placeholder="Search Modules..."
        aria-label="Search modules"
        className="pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg w-56 focus:outline-none focus:ring-2 focus:ring-amber-400"
      />
      {q && (
        <div className="absolute right-0 top-full mt-1 w-72 bg-white border border-gray-200 rounded-lg shadow-xl py-1 z-[100]">
          {results.length === 0 && <p className="px-3 py-2 text-sm text-gray-400">No module found for “{search.trim()}”</p>}
          {results.map((item) => (
            <Link key={`${item.group}-${item.label}-${item.href}`} href={item.href} onClick={() => setSearch("")} className="block px-3 py-2 hover:bg-amber-50">
              <span className="block text-[11px] text-gray-400">{item.group}</span>
              <span className="block text-sm text-gray-700">{item.label}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
