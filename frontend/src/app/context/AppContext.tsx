"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  text: string;
}

interface AppContextType {
  user: UserProfile | null;
  token: string | null;
  selectedDocIds: string[];
  login: (token: string, user: UserProfile) => void;
  logout: () => void;
  toggleDocSelection: (docId: string) => void;
  clearDocSelection: () => void;
  apiBaseUrl: string;
  toasts: ToastMessage[];
  showToast: (text: string, type?: "success" | "error" | "info" | "warning") => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const apiBaseUrl = "http://localhost:8000/api";

  // Load auth state from localStorage on load
  useEffect(() => {
    const savedToken = localStorage.getItem("documind_token");
    const savedUser = localStorage.getItem("documind_user");
    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
      } catch (e) {
        console.error("Failed to parse saved user", e);
        localStorage.removeItem("documind_token");
        localStorage.removeItem("documind_user");
      }
    }
    setIsLoading(false);
  }, []);

  const login = (newToken: string, newUser: UserProfile) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem("documind_token", newToken);
    localStorage.setItem("documind_user", JSON.stringify(newUser));
    showToast(`Welcome back, ${newUser.full_name || newUser.email}!`, "success");
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setSelectedDocIds([]);
    localStorage.removeItem("documind_token");
    localStorage.removeItem("documind_user");
    showToast("Successfully logged out", "info");
  };

  const toggleDocSelection = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const clearDocSelection = () => {
    setSelectedDocIds([]);
  };

  const showToast = (text: string, type: "success" | "error" | "info" | "warning" = "success") => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, text }]);
    // Auto dismiss after 4 seconds
    setTimeout(() => {
      dismissToast(id);
    }, 4000);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0b0f19] flex items-center justify-center">
        <div className="flex flex-col items-center">
          <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="mt-4 text-slate-400 font-medium animate-pulse">Initializing DocuMind AI...</p>
        </div>
      </div>
    );
  }

  return (
    <AppContext.Provider
      value={{
        user,
        token,
        selectedDocIds,
        login,
        logout,
        toggleDocSelection,
        clearDocSelection,
        apiBaseUrl,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
