"use client";
import { Menu, LogOut } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ModuleSearch } from "./module-search";

interface HeaderProps {
  onMenu: () => void;
  title: string;
  subtitle?: string;
}

export function Header({ title, subtitle, onMenu }: HeaderProps) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-20 bg-white border-b border-gray-200 gap-2 px-4 lg:px-8 py-4 flex items-center justify-between">
      <button type="button" aria-label="Open navigation" onClick={onMenu} className="lg:hidden p-2"><Menu size={20}/></button>
      <div className="flex-1 min-w-0">
        <h1 className="font-serif text-2xl sm:text-3xl tracking-tight text-stone-900">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        <ModuleSearch />
        {/* User */}
        {user && (
          <div className="flex items-center gap-3">
            <div className="hidden md:block text-right">
              <p className="text-sm font-medium text-gray-800">{user.name}</p>
              <p className="text-xs text-gray-400">{user.email}</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
              <span className="text-sm font-bold text-blue-700">
                {user.name.split(" ").map((n) => n[0]).join("").substring(0, 2).toUpperCase()}
              </span>
            </div>
            <button
              onClick={logout}
              title="Logout"
              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
