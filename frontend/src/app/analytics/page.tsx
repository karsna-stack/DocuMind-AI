"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "../context/AppContext";
import {
  BarChart3,
  Loader,
  TrendingUp,
  FileText,
  MessageSquare,
  Users,
  Compass,
  PieChart
} from "lucide-react";

interface AnalyticsData {
  total_documents: number;
  total_users: number;
  documents_by_category: { category: string; count: number }[];
  documents_by_status: { status: string; count: number }[];
  upload_trends: { date: string; count: number }[];
  ai_questions_count: number;
  frequent_topics: { topic: string; count: number }[];
}

export default function AnalyticsDashboard() {
  const { user, token, apiBaseUrl, showToast } = useApp();
  const router = useRouter();
  
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      router.push("/auth");
    }
  }, [user, router]);

  useEffect(() => {
    const fetchAnalytics = async () => {
      if (!token) return;
      try {
        const res = await fetch(`${apiBaseUrl}/analytics`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const analData = await res.json();
          setData(analData);
        } else {
          throw new Error("Failed to load analytics.");
        }
      } catch (err: any) {
        showToast(err.message || "Could not retrieve analytics data.", "error");
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, [token]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[75vh]">
        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-slate-400 text-sm animate-pulse">Assembling Statistical Intelligence...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-20">
        <AlertTriangle size={48} className="mx-auto text-amber-500 mb-4" />
        <h2 className="text-lg font-bold text-slate-200">No Data Available</h2>
        <p className="text-slate-500 text-xs mt-1">Upload documents to generate system telemetry.</p>
      </div>
    );
  }

  // Calculate percentages for categories
  const categories = data.documents_by_category || [];
  const maxCategoryCount = Math.max(...categories.map((c) => c.count), 1);
  const totalCategoryCount = categories.reduce((sum, c) => sum + c.count, 0);

  // Calculate percentages for statuses
  const statuses = data.documents_by_status || [];
  const totalStatusCount = statuses.reduce((sum, s) => sum + s.count, 0);
  const statusColors: Record<string, string> = {
    Completed: "#10b981", // green
    Processing: "#f59e0b", // yellow
    Uploaded: "#6366f1", // blue
    Failed: "#ef4444", // red
  };

  // Upload Trends calculations for SVG Area Chart
  const trends = data.upload_trends || [];
  const maxTrendCount = Math.max(...trends.map((t) => t.count), 4);
  const chartWidth = 500;
  const chartHeight = 150;
  const padding = 20;

  // Generate SVG path for Trend Line
  let trendPoints = "";
  let areaPoints = `0,${chartHeight - padding} `; // start at bottom left
  
  if (trends.length > 1) {
    const xStep = (chartWidth - padding * 2) / (trends.length - 1);
    trends.forEach((t, i) => {
      const x = padding + i * xStep;
      const y = chartHeight - padding - ((t.count / maxTrendCount) * (chartHeight - padding * 2));
      trendPoints += `${i === 0 ? "M" : "L"} ${x} ${y} `;
      areaPoints += `L ${x} ${y} `;
    });
    // close area path
    areaPoints += `L ${padding + (trends.length - 1) * xStep},${chartHeight - padding} Z`;
  } else if (trends.length === 1) {
    // Single point fallback
    const x = chartWidth / 2;
    const y = chartHeight / 2;
    trendPoints = `M ${padding} ${y} L ${chartWidth - padding} ${y}`;
    areaPoints = `M ${padding} ${chartHeight - padding} L ${padding} ${y} L ${chartWidth - padding} ${y} L ${chartWidth - padding} ${chartHeight - padding} Z`;
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl lg:text-3xl font-bold text-slate-100 flex items-center gap-2">
          Workspace Analytics
        </h1>
        <p className="text-slate-400 text-xs mt-1">
          Detailed telemetry, trends, document distributions, and NLP search queries.
        </p>
      </div>

      {/* Numerical Stats Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 rounded-xl bg-indigo-600/10 text-indigo-400 border border-indigo-500/10">
            <FileText size={20} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Documents</span>
            <span className="text-xl font-extrabold text-slate-200">{data.total_documents}</span>
          </div>
        </div>
        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-600/10 text-purple-400 border border-purple-500/10">
            <MessageSquare size={20} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">AI RAG Inquiries</span>
            <span className="text-xl font-extrabold text-slate-200">{data.ai_questions_count}</span>
          </div>
        </div>
        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-600/10 text-emerald-400 border border-emerald-500/10">
            <TrendingUp size={20} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Successful Rate</span>
            <span className="text-xl font-extrabold text-slate-200">
              {data.total_documents > 0
                ? `${(
                    (data.documents_by_status.find((s) => s.status === "Completed")?.count || 0) /
                    data.total_documents * 100
                  ).toFixed(0)}%`
                : "100%"}
            </span>
          </div>
        </div>
        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 rounded-xl bg-slate-600/10 text-slate-400 border border-slate-700/10">
            <Users size={20} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Active Users</span>
            <span className="text-xl font-extrabold text-slate-200">{data.total_users}</span>
          </div>
        </div>
      </div>

      {/* Graphs Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* 1. Upload Trends Line Graph */}
        <div className="glass-panel p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-100 mb-4 flex items-center gap-1.5">
              <TrendingUp size={16} className="text-indigo-400" />
              Upload Activity Trend (Last 7 Ingestion Days)
            </h3>
            
            <div className="w-full mt-6">
              <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-auto overflow-visible">
                {/* Horizontal grid lines */}
                <line x1={padding} y1={padding} x2={chartWidth - padding} y2={padding} stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                <line x1={padding} y1={chartHeight / 2} x2={chartWidth - padding} y2={chartHeight / 2} stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                <line x1={padding} y1={chartHeight - padding} x2={chartWidth - padding} y2={chartHeight - padding} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

                {/* Gradient Areas */}
                <defs>
                  <linearGradient id="chart-glow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity="0.00" />
                  </linearGradient>
                </defs>

                {/* Draw Area */}
                {trends.length > 0 && <path d={areaPoints} fill="url(#chart-glow)" />}

                {/* Draw Trend Line */}
                {trends.length > 0 && (
                  <path
                    d={trendPoints}
                    fill="none"
                    stroke="#6366f1"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="glow-primary"
                  />
                )}

                {/* Draw Points */}
                {trends.length > 0 && trends.map((t, i) => {
                  const xStep = (chartWidth - padding * 2) / (trends.length - 1 || 1);
                  const x = padding + i * xStep;
                  const y = chartHeight - padding - ((t.count / maxTrendCount) * (chartHeight - padding * 2));
                  return (
                    <g key={i}>
                      <circle cx={x} cy={y} r="4" fill="#ffffff" stroke="#6366f1" strokeWidth="2.5" className="cursor-pointer" />
                      {/* Label on top of point */}
                      <text x={x} y={y - 8} textAnchor="middle" fill="#a855f7" className="text-[9px] font-black">{t.count}</text>
                    </g>
                  );
                })}
              </svg>
              
              {/* X Axis Labels */}
              <div className="flex justify-between text-[8px] text-slate-500 font-bold px-[20px] mt-2 uppercase tracking-wider">
                {trends.map((t, idx) => (
                  <span key={idx}>{t.date.split("-").slice(1).join("/")}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Status Distribution (Status Pie-Bar Chart) */}
        <div className="glass-panel p-6 rounded-2xl">
          <h3 className="text-sm font-bold text-slate-100 mb-6 flex items-center gap-1.5">
            <PieChart size={16} className="text-indigo-400" />
            Ingestion Pipeline Statuses
          </h3>

          {totalStatusCount === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs">No active pipeline runs.</div>
          ) : (
            <div className="space-y-4">
              {/* Stacked Progress Bar */}
              <div className="w-full h-4 bg-slate-900 rounded-full overflow-hidden flex border border-slate-800">
                {statuses.map((status) => {
                  if (status.count === 0) return null;
                  const percent = (status.count / totalStatusCount) * 100;
                  const color = statusColors[status.status] || "#64748b";
                  return (
                    <div
                      key={status.status}
                      className="h-full transition-all duration-500"
                      style={{ width: `${percent}%`, backgroundColor: color }}
                      title={`${status.status}: ${status.count} (${percent.toFixed(0)}%)`}
                    />
                  );
                })}
              </div>

              {/* Status List grid */}
              <div className="grid grid-cols-2 gap-4 pt-4">
                {statuses.map((status) => {
                  const percent = totalStatusCount > 0 ? ((status.count / totalStatusCount) * 100).toFixed(0) : "0";
                  const color = statusColors[status.status] || "#64748b";
                  return (
                    <div key={status.status} className="p-3 bg-[#070b13] border border-slate-800/80 rounded-xl flex items-center gap-3">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }}></span>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          {status.status}
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                          <span className="text-sm font-extrabold text-slate-200">{status.count}</span>
                          <span className="text-[9px] text-slate-500">({percent}%)</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 3. Category Breakdown (Horizontal Bar chart) */}
        <div className="glass-panel p-6 rounded-2xl">
          <h3 className="text-sm font-bold text-slate-100 mb-6 flex items-center gap-1.5">
            <BarChart3 size={16} className="text-indigo-400" />
            Classified Document Categories
          </h3>

          <div className="space-y-4 pr-1">
            {categories.map((cat, idx) => {
              const percent = totalCategoryCount > 0 ? (cat.count / totalCategoryCount) * 100 : 0;
              const progressWidth = (cat.count / maxCategoryCount) * 100;
              const barColors = ["bg-indigo-600", "bg-purple-600", "bg-emerald-600", "bg-amber-600", "bg-red-650", "bg-slate-650"];
              const colorClass = barColors[idx % barColors.length];

              return (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-300">{cat.category}</span>
                    <div className="flex gap-2">
                      <span className="text-slate-400">{cat.count}</span>
                      <span className="text-slate-500 text-[10px]">({percent.toFixed(0)}%)</span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
                      style={{ width: `${progressWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Most Frequent RAG Search Topics */}
        <div className="glass-panel p-6 rounded-2xl">
          <h3 className="text-sm font-bold text-slate-100 mb-6 flex items-center gap-1.5">
            <Compass size={16} className="text-indigo-400" />
            Most Frequently Queried Concepts
          </h3>

          <div className="space-y-3">
            {data.frequent_topics.length === 0 || data.frequent_topics.every((t) => t.count === 0) ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                No chat history found. Ask AI questions in Chat Workspace to see concepts.
              </div>
            ) : (
              data.frequent_topics.map((t, idx) => (
                <div key={t.topic} className="flex items-center justify-between p-3 bg-[#070b13] border border-slate-800/80 rounded-xl">
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-lg bg-indigo-600/10 text-indigo-400 border border-indigo-500/10 flex items-center justify-center text-xs font-bold">
                      #{idx + 1}
                    </div>
                    <span className="text-xs font-semibold text-slate-300">{t.topic}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800/60 border border-slate-700/60 text-[10px] font-bold text-slate-400">
                    {t.count} query hits
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
