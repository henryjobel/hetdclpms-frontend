import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-gray-300/80", className)} />;
}

export function StatCardSkeleton() {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex items-start gap-4" role="status" aria-label="Loading">
      <Skeleton className="h-12 w-12 rounded-xl" />
      <div className="flex-1 space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-20" /><Skeleton className="h-3 w-32" /></div>
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return <div className="space-y-3 px-6 py-6" role="status" aria-label="Loading">{Array.from({length:rows}).map((_,i)=><Skeleton key={i} className="h-10 w-full" />)}</div>;
}
