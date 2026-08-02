"use client";

import React, { useState } from "react";
import { AppProvider, useApp } from "./context/AppContext";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import "./globals.css";
import {
  LayoutDashboard,
  FolderOpen,
  MessageSquare,
  Sparkles,
  BarChart3,
  ShieldCheck,
  LogOut,
  User,
  Menu,
  X,
  FileText
} from "lucide-react";

function RootLayoutContent({ children }: { children: React.ReactNode }) {
  const { user, logout, toasts, dismissToast } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isAuthPage = pathname?.startsWith("/auth");

  const navigation = [
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { name: "Document Library", href: "/library", icon: FolderOpen },
    { name: "AI Chat Workspace", href: "/chat", icon: MessageSquare },
    { name: "Doc Compare", href: "/compare", icon: Sparkles },
    { name: "Analytics", href: "/analytics", icon: BarChart3 },
  ];

  // If admin user, show admin link
  if (user && user.role === "admin") {
    navigation.push({ name: "Admin Dashboard", href: "/admin", icon: ShieldCheck });
  }

  const handleLogout = () => {
    logout();
    router.push("/auth");
  };

  return (
    <html lang="en">
      <head>
        <title>DocuMind AI – Smart Document Intelligence System</title>
        <meta name="description" content="AI-powered system that automatically processes invoices, contracts, reports, resumes, and forms." />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen bg-[#0b0f19] text-slate-100 flex flex-col antialiased">
        {/* Toast Notifier Overlay */}
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center justify-between p-4 rounded-lg shadow-lg border text-sm animate-slide-up ${
                t.type === "success"
                  ? "bg-emerald-950/80 border-emerald-500/30 text-emerald-200"
                  : t.type === "error"
                  ? "bg-red-950/80 border-red-500/30 text-red-200"
                  : t.type === "warning"
                  ? "bg-amber-950/80 border-amber-500/30 text-amber-200"
                  : "bg-indigo-950/80 border-indigo-500/30 text-indigo-200"
              }`}
            >
              <span>{t.text}</span>
              <button
                onClick={() => dismissToast(t.id)}
                className="ml-4 text-slate-400 hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>

        {/* Layout Shell */}
        {isAuthPage || !user ? (
          // Authentication layout (No sidebar)
          <div className="flex-1 flex flex-col">{children}</div>
        ) : (
          // Authenticated App layout (With Sidebar)
          <div className="flex-1 flex flex-col lg:flex-row min-h-screen">
            {/* Mobile Header Bar */}
            <header className="lg:hidden flex items-center justify-between p-4 bg-[#0d1322] border-b border-slate-800">
              <Link href="/dashboard" className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center glow-primary">
                  <FileText size={18} className="text-white" />
                </div>
                <span className="font-extrabold text-lg bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                  DocuMind AI
                </span>
              </Link>
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
            </header>

            {/* Sidebar Navigation */}
            <aside
              className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0d1322] border-r border-slate-800/80 flex flex-col justify-between transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:h-screen ${
                sidebarOpen ? "translate-x-0" : "-translate-x-full"
              }`}
            >
              <div>
                {/* Brand Logo */}
                <div className="p-6 hidden lg:flex items-center gap-3 border-b border-slate-800/50">
                  <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center glow-primary">
                    <FileText size={20} className="text-white" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-extrabold text-base bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                      DocuMind AI
                    </span>
                    <span className="text-[10px] text-slate-500 font-bold tracking-widest uppercase">
                      Enterprise SaaS
                    </span>
                  </div>
                </div>

                {/* Nav Links */}
                <nav className="p-4 space-y-1">
                  {navigation.map((item) => {
                    const isActive = pathname === item.href || pathname?.startsWith(item.href + "/");
                    return (
                      <Link
                        key={item.name}
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all-300 ${
                          isActive
                            ? "bg-indigo-600/10 border-l-2 border-indigo-500 text-indigo-300 font-semibold"
                            : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                        }`}
                      >
                        <item.icon size={18} />
                        {item.name}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              {/* User Profile Summary */}
              <div className="p-4 border-t border-slate-800/60 bg-[#0a0e1a]/80">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-slate-200 border border-slate-700">
                    <User size={18} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold truncate text-slate-200">
                      {user.full_name || "User Account"}
                    </span>
                    <span className="text-[10px] text-slate-500 truncate">{user.email}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-red-400 hover:text-red-300 hover:bg-red-950/20 border border-transparent hover:border-red-900/30 transition-all-300"
                >
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            </aside>

            {/* Mobile Sidebar Overlay */}
            {sidebarOpen && (
              <div
                onClick={() => setSidebarOpen(false)}
                className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
              />
            )}

            {/* Main Application Panel */}
            <main className="flex-1 flex flex-col h-screen overflow-y-auto bg-[#0b0f19]">
              <div className="p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in">{children}</div>
            </main>
          </div>
        )}
      </body>
    </html>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <RootLayoutContent>{children}</RootLayoutContent>
    </AppProvider>
  );
}
