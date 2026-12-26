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
  if (loading) return (<div className={cn("bg-white/95 rounded-2xl border border-gray-200/80 shadow-[0_12px_36px_-20px_rgba(11,31,58,0.35)] p-6 flex items-start gap-4 h-full", className)} role="status" aria-label={`Loading ${title}`}><Skeleton className="h-12 w-12 rounded-xl" /><div className="flex-1 space-y-2"><p className="text-[11px] uppercase tracking-[0.09em] text-gray-500 font-bold truncate">{title}</p><Skeleton className="h-7 w-20" /><Skeleton className="h-3 w-32" /></div></div>);
  const card = (
    <div className={cn("bg-white/95 rounded-2xl border border-gray-200/80 shadow-[0_12px_36px_-20px_rgba(11,31,58,0.35)] p-6 flex items-start gap-4 h-full", href && "transition duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_20px_44px_-20px_rgba(11,31,58,0.4)] cursor-pointer", className)}>
      <div className={cn("p-3 rounded-2xl flex-shrink-0 ring-1 ring-black/5 shadow-inner", iconBg)}>
        <Icon className={cn("w-6 h-6", iconColor)} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] uppercase tracking-[0.09em] text-gray-500 font-bold truncate">{title}</p>
        <p className="text-[26px] leading-8 font-extrabold tracking-tight text-gray-900 mt-1">{value}</p>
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
      <Link href={href} aria-label={`${title} — view all`} className="block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        {card}
      </Link>
    );
  }
  return card;
}
