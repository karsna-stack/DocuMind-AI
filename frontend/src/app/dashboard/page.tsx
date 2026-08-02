"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "../context/AppContext";
import Link from "next/link";
import {
  FileText,
  Clock,
  CheckCircle,
  XCircle,
  UploadCloud,
  FilePlus,
  ArrowRight,
  MessageSquare,
  HelpCircle,
  RefreshCw,
  Search,
  BookOpen
} from "lucide-react";

interface Document {
  id: string;
  name: string;
  file_size: number;
  mime_type: string;
  status: string;
  category: string | null;
  confidence_score: number;
  created_at: string;
}

interface Analytics {
  total_documents: number;
  documents_by_category: { category: string; count: number }[];
  documents_by_status: { status: string; count: number }[];
  upload_trends: { date: string; count: number }[];
  ai_questions_count: number;
  frequent_topics: { topic: string; count: number }[];
}

export default function Dashboard() {
  const { user, token, apiBaseUrl, showToast } = useApp();
  const router = useRouter();
  
  const [documents, setDocuments] = useState<Document[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      router.push("/auth");
    }
  }, [user, router]);

  const fetchData = async () => {
    if (!token) return;
    try {
      // Fetch documents and analytics concurrently
      const [docsRes, analRes] = await Promise.all([
        fetch(`${apiBaseUrl}/documents/list`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${apiBaseUrl}/analytics`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (docsRes.status === 401 || analRes.status === 401) {
        showToast("Session expired. Please log in again.", "error");
        router.push("/auth");
        return;
      }

      if (!docsRes.ok || !analRes.ok) {
        throw new Error("Failed to fetch dashboard data.");
      }

      const docsData = await docsRes.json();
      const analData = await analRes.json();

      setDocuments(docsData);
      setAnalytics(analData);
    } catch (err: any) {
      console.error(err);
      showToast(err.message || "Could not sync dashboard.", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[70vh]">
        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-slate-400 text-sm animate-pulse">Syncing Workspace Intelligence...</p>
      </div>
    );
  }

  // Calculate status statistics directly from docs as fallback
  const total = documents.length;
  const processing = documents.filter((d) => d.status === "Processing").length;
  const completed = documents.filter((d) => d.status === "Completed").length;
  const failed = documents.filter((d) => d.status === "Failed").length;

  const recentDocs = documents.slice(0, 5);

  // SVG Chart Computations (Donut Chart for Category Counts)
  const categoryStats = analytics?.documents_by_category || [];
  const validCategoryCounts = categoryStats.filter((c) => c.count > 0);
  const totalCategoryCount = validCategoryCounts.reduce((acc, c) => acc + c.count, 0);

  // Render SVG Donut slices
  let cumulativePercent = 0;
  const getCoordinatesForPercent = (percent: number) => {
    const x = Math.cos(2 * Math.PI * percent);
    const y = Math.sin(2 * Math.PI * percent);
    return [x, y];
  };

  const donutColors = ["#6366f1", "#a855f7", "#10b981", "#f59e0b", "#ef4444", "#64748b"];

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div className="space-y-8">
      {/* Header and Quick Stats */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-100 flex items-center gap-2">
            Intelligence Console
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Welcome back. Here is a real-time summary of your processed document corpus.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 text-xs font-semibold"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            Sync Dashboard
          </button>
          <Link
            href="/library"
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-2 glow-primary transition-all duration-300"
          >
            <FilePlus size={14} />
            Ingest Files
          </Link>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Documents Card */}
        <div className="glass-panel p-5 rounded-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full -mr-8 -mt-8 group-hover:scale-110 transition-all duration-500"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Total Corpus
            </span>
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/10">
              <FileText size={16} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl lg:text-3xl font-extrabold text-slate-100">{total}</h3>
            <p className="text-[10px] text-slate-500 font-semibold mt-1">
              Active ingested document records
            </p>
          </div>
        </div>

        {/* Processing Card */}
        <div className="glass-panel p-5 rounded-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full -mr-8 -mt-8 group-hover:scale-110 transition-all duration-500"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Processing
            </span>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/10">
              <Clock size={16} className="animate-pulse" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl lg:text-3xl font-extrabold text-slate-100">{processing}</h3>
            <p className="text-[10px] text-slate-500 font-semibold mt-1">
              Currently running OCR / extraction
            </p>
          </div>
        </div>

        {/* Completed Card */}
        <div className="glass-panel p-5 rounded-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full -mr-8 -mt-8 group-hover:scale-110 transition-all duration-500"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Completed
            </span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/10">
              <CheckCircle size={16} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl lg:text-3xl font-extrabold text-slate-100">{completed}</h3>
            <p className="text-[10px] text-slate-500 font-semibold mt-1">
              Embedded & classified in Vector DB
            </p>
          </div>
        </div>

        {/* Failed Card */}
        <div className="glass-panel p-5 rounded-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/5 rounded-full -mr-8 -mt-8 group-hover:scale-110 transition-all duration-500"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Failed Ingestion
            </span>
            <div className="p-2 rounded-lg bg-red-500/10 text-red-400 border border-red-500/10">
              <XCircle size={16} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl lg:text-3xl font-extrabold text-slate-100">{failed}</h3>
            <p className="text-[10px] text-slate-500 font-semibold mt-1">
              Corrupted or parsing failures
            </p>
          </div>
        </div>
      </div>

      {/* Main Charts & Categories Breakout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Side: Recent Uploads */}
        <div className="glass-panel p-6 rounded-2xl lg:col-span-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-base font-bold text-slate-100">Recent Ingestions</h2>
              <Link
                href="/library"
                className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1 group transition-colors"
              >
                Browse Library
                <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>

            {recentDocs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 border border-dashed border-slate-800 rounded-xl bg-slate-900/20">
                <UploadCloud size={32} className="text-slate-600 mb-3" />
                <p className="text-slate-400 text-xs">No documents uploaded yet.</p>
                <Link
                  href="/library"
                  className="mt-3 text-xs text-indigo-400 hover:underline font-semibold"
                >
                  Upload your first PDF
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-800/60 pb-3">
                      <th className="pb-3 font-semibold">Document Name</th>
                      <th className="pb-3 font-semibold">Category</th>
                      <th className="pb-3 font-semibold">Confidence</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40">
                    {recentDocs.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-800/10 group transition-colors">
                        <td className="py-3.5 font-medium text-slate-200 pr-2 max-w-[150px] truncate">
                          <Link href={`/document/${doc.id}`} className="hover:text-indigo-400 hover:underline block truncate">
                            {doc.name}
                          </Link>
                          <span className="text-[10px] text-slate-500 block mt-0.5">
                            {formatFileSize(doc.file_size)}
                          </span>
                        </td>
                        <td className="py-3.5 text-slate-300">
                          {doc.category ? (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-950/40 border border-indigo-800/30 text-indigo-300 text-[10px] font-semibold">
                              {doc.category}
                            </span>
                          ) : (
                            <span className="text-slate-500 font-medium">Unclassified</span>
                          )}
                        </td>
                        <td className="py-3.5 text-slate-400 font-medium">
                          {doc.category ? `${(doc.confidence_score * 100).toFixed(0)}%` : "-"}
                        </td>
                        <td className="py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              doc.status === "Completed"
                                ? "bg-emerald-950/30 border-emerald-500/20 text-emerald-400"
                                : doc.status === "Processing"
                                ? "bg-amber-950/30 border-amber-500/20 text-amber-400"
                                : doc.status === "Failed"
                                ? "bg-red-950/30 border-red-500/20 text-red-400"
                                : "bg-slate-800/50 border-slate-700/50 text-slate-400"
                            }`}
                          >
                            {doc.status}
                          </span>
                        </td>
                        <td className="py-3.5 text-right">
                          <Link
                            href={`/document/${doc.id}`}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-800/80 border border-slate-700 hover:bg-indigo-600 hover:border-indigo-500 text-slate-400 hover:text-white transition-all duration-300"
                          >
                            <BookOpen size={12} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Quick Info Bar */}
          {analytics && analytics.ai_questions_count > 0 && (
            <div className="flex items-center gap-3 p-3 mt-6 bg-indigo-950/20 border border-indigo-900/30 rounded-xl text-xs text-indigo-300">
              <MessageSquare size={16} className="text-indigo-400 shrink-0" />
              <span>
                You have asked <strong>{analytics.ai_questions_count}</strong> questions in the Chat Workspace.
              </span>
            </div>
          )}
        </div>

        {/* Right Side: Category Breakdown */}
        <div className="glass-panel p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-100 mb-6">Corpus Categories</h2>

            {totalCategoryCount === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
                <HelpCircle size={32} className="mb-3 text-slate-700" />
                <p className="text-xs">No classified data yet.</p>
                <p className="text-[10px] mt-1">Upload files to trigger classification.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* SVG Donut Chart */}
                <div className="flex justify-center relative">
                  <svg width="150" height="150" viewBox="-1 -1 2 2" className="transform -rotate-90">
                    {validCategoryCounts.map((cat, idx) => {
                      const percent = cat.count / totalCategoryCount;
                      const [startX, startY] = getCoordinatesForPercent(cumulativePercent);
                      cumulativePercent += percent;
                      const [endX, endY] = getCoordinatesForPercent(cumulativePercent);
                      const largeArcFlag = percent > 0.5 ? 1 : 0;
                      const pathData = [
                        `M ${startX} ${startY}`,
                        `A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}`,
                        `L 0 0`,
                      ].join(" ");
                      const color = donutColors[idx % donutColors.length];
                      return <path key={cat.category} d={pathData} fill={color} />;
                    })}
                    {/* Inner hole for donut */}
                    <circle r="0.65" fill="#0d1424" />
                  </svg>
                  
                  {/* Center Text */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-black text-slate-100">{total}</span>
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">
                      Files
                    </span>
                  </div>
                </div>

                {/* Legend list */}
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {validCategoryCounts.map((cat, idx) => {
                    const color = donutColors[idx % donutColors.length];
                    const percent = ((cat.count / totalCategoryCount) * 100).toFixed(0);
                    return (
                      <div key={cat.category} className="flex items-center justify-between text-xs p-1 hover:bg-slate-800/20 rounded-md">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }}></span>
                          <span className="font-semibold text-slate-300">{cat.category}</span>
                        </div>
                        <div className="flex items-center gap-2 font-medium">
                          <span className="text-slate-400">{cat.count}</span>
                          <span className="text-slate-500 text-[10px]">({percent}%)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          
          {/* Quick action card inside panel */}
          <div className="p-3.5 bg-slate-900/40 border border-slate-800 rounded-xl mt-6 text-center text-xs">
            <span className="text-slate-400">Want to compare changes?</span>{" "}
            <Link href="/compare" className="text-indigo-400 hover:text-indigo-300 font-semibold hover:underline flex items-center justify-center gap-1 mt-1">
              Start Document Comparison
              <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
