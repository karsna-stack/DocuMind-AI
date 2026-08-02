"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "../context/AppContext";
import Link from "next/link";
import {
  Sparkles,
  ArrowRightLeft,
  Loader,
  AlertTriangle,
  CheckCircle,
  XCircle,
  FileText,
  FolderOpen,
  Info
} from "lucide-react";

interface Document {
  id: string;
  name: string;
  category: string | null;
  status: string;
}

interface ComparisonResult {
  similarities: string[];
  differences: string[];
  changed_clauses: string[];
  missing_information: string[];
  important_risks: string[];
  summary_conclusion: string;
}

export default function DocumentComparison() {
  const { user, token, apiBaseUrl, showToast } = useApp();
  const router = useRouter();

  const [documents, setDocuments] = useState<Document[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);

  // Selector states
  const [docAId, setDocAId] = useState("");
  const [docBId, setDocBId] = useState("");

  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      router.push("/auth");
    }
  }, [user, router]);

  useEffect(() => {
    const fetchDocs = async () => {
      if (!token) return;
      try {
        const res = await fetch(`${apiBaseUrl}/documents/list`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          // Only documents that have completed processing can be compared
          setDocuments(data.filter((d: Document) => d.status === "Completed"));
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingDocs(false);
      }
    };
    fetchDocs();
  }, [token]);

  const handleCompare = async () => {
    if (!docAId || !docBId) {
      showToast("Please select two documents to compare.", "warning");
      return;
    }

    if (docAId === docBId) {
      showToast("Cannot compare a document to itself. Select two different documents.", "warning");
      return;
    }

    setLoadingCompare(true);
    setComparison(null);

    try {
      const res = await fetch(`${apiBaseUrl}/compare`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          doc_a_id: docAId,
          doc_b_id: docBId
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || "Comparison failed.");
      }

      const data = await res.json();
      setComparison(data.comparison_results);
      showToast("AI comparison complete!", "success");
    } catch (err: any) {
      showToast(err.message || "Failed to compare documents.", "error");
    } finally {
      setLoadingCompare(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl lg:text-3xl font-bold text-slate-100 flex items-center gap-2">
          Document Comparison
        </h1>
        <p className="text-slate-400 text-xs mt-1">
          Perform a side-by-side AI analysis to audit similarities, discrepancies, missing clauses, and risks.
        </p>
      </div>

      {/* Comparison Selector */}
      <div className="glass-panel p-6 rounded-2xl">
        <div className="grid grid-cols-1 md:grid-cols-7 gap-4 items-center">
          {/* Document A Dropdown */}
          <div className="md:col-span-3 space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Document A (Base File)
            </label>
            <select
              value={docAId}
              onChange={(e) => setDocAId(e.target.value)}
              className="w-full bg-[#070b13] border border-slate-800/80 focus:border-indigo-500/50 rounded-xl py-2.5 px-3 text-xs text-slate-200 focus:outline-none"
              disabled={loadingDocs || loadingCompare}
            >
              <option value="">-- Choose Base Document --</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} ({doc.category || "Unclassified"})
                </option>
              ))}
            </select>
          </div>

          {/* Interactive Arrow Indicator */}
          <div className="md:col-span-1 flex items-center justify-center pt-4 md:pt-0">
            <div className="w-10 h-10 rounded-full bg-slate-900 border border-slate-800/80 flex items-center justify-center text-indigo-400 glow-primary shrink-0">
              <ArrowRightLeft size={16} />
            </div>
          </div>

          {/* Document B Dropdown */}
          <div className="md:col-span-3 space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Document B (Compare File)
            </label>
            <select
              value={docBId}
              onChange={(e) => setDocBId(e.target.value)}
              className="w-full bg-[#070b13] border border-slate-800/80 focus:border-indigo-500/50 rounded-xl py-2.5 px-3 text-xs text-slate-200 focus:outline-none"
              disabled={loadingDocs || loadingCompare}
            >
              <option value="">-- Choose Compare Document --</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} ({doc.category || "Unclassified"})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Submit button */}
        <div className="mt-6 flex justify-end">
          <button
            onClick={handleCompare}
            disabled={loadingCompare || !docAId || !docBId}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold glow-primary disabled:opacity-50 transition-all duration-300 flex items-center justify-center gap-2"
          >
            {loadingCompare ? (
              <>
                <Loader size={14} className="animate-spin" />
                Auditing discrepancies...
              </>
            ) : (
              <>
                <Sparkles size={14} />
                Run AI Audit
              </>
            )}
          </button>
        </div>
      </div>

      {/* Comparison Results Dashboard */}
      {loadingCompare && (
        <div className="py-20 flex flex-col items-center justify-center">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="mt-4 text-slate-400 text-xs">Cross-referencing legal obligations & numeric variables...</p>
        </div>
      )}

      {comparison && (
        <div className="space-y-6 animate-fade-in">
          {/* Executive conclusion summary */}
          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-indigo-500">
            <h2 className="text-sm font-extrabold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Info size={14} className="text-indigo-400" />
              Executive Audit Conclusion
            </h2>
            <p className="text-slate-200 text-xs leading-relaxed">
              {comparison.summary_conclusion}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 1. Similarities Card */}
            <div className="glass-panel p-6 rounded-2xl space-y-4">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle size={14} className="text-emerald-400" />
                Common Clauses & Similarities
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300 list-none pr-2">
                {comparison.similarities.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mt-1.5"></span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* 2. Differences Card */}
            <div className="glass-panel p-6 rounded-2xl space-y-4">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <XCircle size={14} className="text-red-400" />
                Mismatches & Discrepancies
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300 list-none pr-2">
                {comparison.differences.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 mt-1.5"></span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* 3. Changed Clauses Card */}
            <div className="glass-panel p-6 rounded-2xl space-y-4">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowRightLeft size={14} className="text-amber-400" />
                Modified Values & Terms
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300 list-none pr-2">
                {comparison.changed_clauses.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-1.5"></span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* 4. Missing Information Card */}
            <div className="glass-panel p-6 rounded-2xl space-y-4">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <FileText size={14} className="text-slate-400" />
                Missing Provisions
              </h3>
              {comparison.missing_information.length === 0 ? (
                <p className="text-slate-500 text-xs italic">No critical missing information detected.</p>
              ) : (
                <ul className="space-y-2.5 text-xs text-slate-300 list-none pr-2">
                  {comparison.missing_information.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0 mt-1.5"></span>
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Risks warning notification card */}
          {comparison.important_risks.length > 0 && (
            <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-red-500 bg-red-950/5">
              <h3 className="text-xs font-bold text-red-400 uppercase tracking-wider mb-4 flex items-center gap-1.5">
                <AlertTriangle size={14} />
                Identified Operational & Legal Risks
              </h3>
              <ul className="space-y-2 text-xs text-slate-200 list-none">
                {comparison.important_risks.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 mt-1.5"></span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Empty State when no compare is loaded */}
      {!comparison && !loadingCompare && (
        <div className="flex flex-col items-center justify-center py-20 border border-dashed border-slate-800 rounded-2xl bg-slate-900/10">
          <ArrowRightLeft size={36} className="text-slate-700 mb-3" />
          <p className="text-slate-400 text-xs">Choose two documents and click 'Run AI Audit'.</p>
          <p className="text-[10px] text-slate-500 mt-1">Audit similarities, changes, and legal loopholes side-by-side.</p>
        </div>
      )}
    </div>
  );
}
