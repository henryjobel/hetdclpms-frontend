"use client";
import { Bell, LogOut } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ModuleSearch } from "./module-search";

interface HeaderProps {
  title: string;
  subtitle?: string;
}

export function Header({ title, subtitle }: HeaderProps) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-xl border-b border-gray-200/80 shadow-[0_8px_30px_-24px_rgba(11,31,58,0.5)] px-8 py-5 flex items-center justify-between">
      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight text-gray-900">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        <ModuleSearch />
        {/* Notifications */}
        <button className="relative p-2.5 text-gray-500 hover:bg-amber-50 hover:text-amber-700 rounded-xl ring-1 ring-gray-200/80 bg-white transition-colors">
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
        </button>

        {/* User */}
        {user && (
          <div className="flex items-center gap-3">
            <div className="hidden md:block text-right">
              <p className="text-sm font-medium text-gray-800">{user.name}</p>
              <p className="text-xs text-gray-400">{user.email}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0b1f3a] to-[#1d3a5f] ring-2 ring-amber-300/70 shadow flex items-center justify-center shrink-0">
              <span className="text-sm font-bold text-amber-200">
                {user.name.split(" ").map((n) => n[0]).join("").substring(0, 2).toUpperCase()}
              </span>
            </div>
            <button
              onClick={logout}
              title="Logout"
              className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl ring-1 ring-gray-200/80 bg-white transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
