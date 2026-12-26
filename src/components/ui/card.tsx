import { cn } from "@/lib/utils";

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export function Card({ children, className }: CardProps) {
  return (
    <div className={cn("bg-white/95 rounded-2xl border border-gray-200/80 shadow-[0_10px_36px_-18px_rgba(11,31,58,0.28),0_2px_8px_-4px_rgba(11,31,58,0.10)]", className)}>
      {children}
    </div>
  );
}

export function CardHeader({ children, className }: CardProps) {
  return (
    <div className={cn("px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-white to-amber-50/50 rounded-t-2xl", className)}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className }: CardProps) {
  return (
    <h3 className={cn("text-[15px] font-bold tracking-tight text-gray-900", className)}>
      {children}
    </h3>
  );
}

export function CardContent({ children, className }: CardProps) {
  return (
    <div className={cn("px-6 py-5", className)}>
      {children}
    </div>
  );
}
