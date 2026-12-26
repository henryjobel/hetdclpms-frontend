import Link from "next/link";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  iconColor?: string;
  iconBg?: string;
  trend?: { value: number; label: string };
  className?: string;
  loading?: boolean;
  href?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconColor = "text-blue-600",
  iconBg = "bg-blue-50",
  trend,
  className,
  loading = false,
  href,
}: StatCardProps) {
  if (loading) return (<div className={cn("bg-white rounded-2xl border border-gray-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-6 flex items-start gap-4 h-full", className)} role="status" aria-label={`Loading ${title}`}><Skeleton className="h-12 w-12 rounded-xl" /><div className="flex-1 space-y-2"><p className="text-sm text-gray-500 font-medium truncate">{title}</p><Skeleton className="h-7 w-20" /><Skeleton className="h-3 w-32" /></div></div>);
  const card = (
    <div className={cn("bg-white rounded-2xl border border-gray-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-6 flex items-start gap-4 h-full", href && "transition hover:border-blue-300 hover:shadow-md cursor-pointer", className)}>
      <div className={cn("p-3 rounded-2xl flex-shrink-0 ring-1 ring-inset ring-black/5", iconBg)}>
        <Icon className={cn("w-6 h-6", iconColor)} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-gray-500 font-medium truncate">{title}</p>
        <p className="text-2xl font-extrabold tracking-tight text-gray-900 mt-0.5 tabular-nums">{value}</p>
        {subtitle && <p className="text-xs text-gray-400 mt-1">{subtitle}</p>}
        {trend && (
          <div className="flex items-center gap-1 mt-2">
            <span className={cn("text-xs font-medium", trend.value >= 0 ? "text-green-600" : "text-red-600")}>
              {trend.value >= 0 ? "▲" : "▼"} {Math.abs(trend.value)}%
            </span>
            <span className="text-xs text-gray-400">{trend.label}</span>
          </div>
        )}
      </div>
    </div>
  );
  if (href) {
    return (
      <Link href={href} aria-label={`${title} — view all`} className="block h-full rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        {card}
      </Link>
    );
  }
  return card;
}
