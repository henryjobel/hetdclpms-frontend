"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { StatCardSkeleton, ListSkeleton, Skeleton } from "@/components/ui/skeleton";

interface MainLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export function MainLayout({ children, title, subtitle }: MainLayoutProps) {
  const { user, loading } = useAuth();
  const navigation = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50" role="status" aria-label="Loading dashboard">
        <div className="fixed inset-y-0 left-0 hidden lg:block w-64 bg-white border-r border-gray-200 p-6 space-y-4">
          <Skeleton className="h-10 w-48" />
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}
        </div>
        <div className="lg:ml-64 p-6 space-y-6">
          <Skeleton className="h-8 w-56" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => <StatCardSkeleton key={i} />)}
          </div>
          <div className="bg-white rounded-xl border border-gray-200"><ListSkeleton rows={5} /></div>
        </div>
      </div>
    );
  }

  if (!user) return null;

  if (pathname.startsWith("/project-module/")) {
    return <div className="p-6">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="hidden lg:block"><Sidebar /></div>
      <dialog ref={navigation} aria-label="Navigation" className="mobile-navigation" onClick={(event) => {
        if (event.target === event.currentTarget) navigation.current?.close();
      }}>
        <Sidebar />
        <button className="drawer-close" aria-label="Close navigation" onClick={() => navigation.current?.close()}>×</button>
      </dialog>
      <div className="lg:ml-64 flex flex-col min-h-screen">
        <Header onMenu={() => navigation.current?.showModal()} title={title} subtitle={subtitle} />
        <main className="flex-1 min-w-0 px-4 py-5 lg:px-8 lg:py-7">{children}</main>
      </div>
    </div>
  );
}
