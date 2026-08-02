"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useApp } from "../../context/AppContext";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  Clock,
  CheckCircle,
  XCircle,
  Tag,
  Calendar,
  AlertTriangle,
  Send,
  Loader,
  Brain,
  ShieldCheck,
  User,
  ListTodo,
  Info,
  ChevronRight
} from "lucide-react";

interface Document {
  id: string;
  name: string;
  file_size: number;
  mime_type: string;
  status: string;
  category: string | null;
  confidence_score: number;
  error_message: string | null;
  created_at: string;
}

interface Summary {
  summary: string;
  key_points: string[];
  important_dates: { date: string; description: string }[];
  entities: { name: string; type: string }[];
  action_items: string[];
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  citations?: { document_name: string; page_number: number; content_snippet: string }[];
  source_chunks?: { content: string; page_number: number }[];
}

export default function DocumentDetails() {
  const { id } = useParams();
  const { user, token, apiBaseUrl, showToast } = useApp();
  const router = useRouter();

  const [doc, setDoc] = useState<Document | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [extraction, setExtraction] = useState<Record<str, any> | null>(null);
  
  const [activeTab, setActiveTab] = useState<"summary" | "extraction" | "chat">("summary");
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);

  // Chat states
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSessionId, setChatSessionId] = useState<string | null>(null);

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      router.push("/auth");
    }
  }, [user, router]);

  const fetchDocDetails = async () => {
    if (!token || !id) return;
    try {
      setLoading(true);
      const res = await fetch(`${apiBaseUrl}/documents/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!res.ok) {
        throw new Error("Failed to load document details.");
      }

      const docData = await res.json();
      setDoc(docData);
      
      // If completed, fetch summary and extraction
      if (docData.status === "Completed") {
        const [sumRes, extRes] = await Promise.all([
          fetch(`${apiBaseUrl}/documents/${id}/summary`, {
            headers: { Authorization: `Bearer ${token}` }
          }),
          fetch(`${apiBaseUrl}/documents/${id}/extraction`, {
            headers: { Authorization: `Bearer ${token}` }
          })
        ]);

        if (sumRes.ok) {
          const sumData = await sumRes.json();
          setSummary(sumData);
        }
        if (extRes.ok) {
          const extData = await extRes.json();
          setExtraction(extData);
        }
      }
    } catch (err: any) {
      showToast(err.message || "Failed to load document info.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocDetails();
  }, [token, id]);

  // Set up chat session for this document
  const initChatSession = async () => {
    if (!token || !doc) return;
    try {
      const res = await fetch(`${apiBaseUrl}/chat/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ title: `Query: ${doc.name}` })
      });

      if (res.ok) {
        const data = await res.json();
        setChatSessionId(data.id);
        setChatMessages([
          {
            role: "assistant",
            content: `Hello! I am DocuMind RAG. I have indexed **${doc.name}** and generated embeddings. Ask me anything about its contents!`
          }
        ]);
      }
    } catch (e) {
      console.error("Failed to start chat session", e);
    }
  };

  useEffect(() => {
    if (doc && doc.status === "Completed" && activeTab === "chat" && !chatSessionId) {
      initChatSession();
    }
  }, [doc, activeTab]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !token || !chatSessionId || !id) return;

    const userMessage = chatInput.trim();
    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setChatLoading(true);

    try {
      const res = await fetch(`${apiBaseUrl}/chat/sessions/${chatSessionId}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          question: userMessage,
          document_ids: [id]
        })
      });

      if (!res.ok) {
        throw new Error("Chat query failed.");
      }

      const data = await res.json();
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.content,
          citations: data.citations,
          source_chunks: data.source_chunks
        }
      ]);
    } catch (err: any) {
      showToast(err.message || "Failed to query document.", "error");
    } finally {
      setChatLoading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[75vh]">
        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-slate-400 text-sm animate-pulse">Retrieving Extracted Intelligence...</p>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="text-center py-20">
        <AlertTriangle size={48} className="mx-auto text-amber-500 mb-4" />
        <h2 className="text-lg font-bold text-slate-200">Document Not Found</h2>
        <p className="text-slate-500 text-xs mt-1">This document does not exist or you lack permission.</p>
        <Link href="/library" className="mt-4 inline-block text-indigo-400 hover:underline text-xs font-semibold">
          Back to Library
        </Link>
      </div>
    );
  }

  const isCompleted = doc.status === "Completed";
  const isProcessing = doc.status === "Processing";

  return (
    <div className="space-y-6">
      {/* Navigation Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
        <Link href="/library" className="hover:text-slate-300 flex items-center gap-1">
          <ArrowLeft size={12} />
          Library
        </Link>
        <ChevronRight size={10} />
        <span className="text-slate-400 truncate max-w-xs">{doc.name}</span>
      </div>

      {/* Main Grid: Details Header & Tabs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Side: Document Overview Card */}
        <div className="glass-panel p-6 rounded-2xl space-y-6">
          <div className="flex items-start justify-between">
            <div className="p-3 rounded-xl bg-indigo-600/10 text-indigo-400 border border-indigo-500/10">
              <FileText size={24} />
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                doc.status === "Completed"
                  ? "bg-emerald-950/30 border-emerald-500/20 text-emerald-400"
                  : doc.status === "Processing"
                  ? "bg-amber-950/30 border-amber-500/20 text-amber-400 animate-pulse"
                  : "bg-red-950/30 border-red-500/20 text-red-400"
              }`}
            >
              {doc.status}
            </span>
          </div>

          <div>
            <h1 className="text-lg font-bold text-slate-100 break-words leading-tight">{doc.name}</h1>
            <span className="text-slate-500 text-[10px] block mt-1">
              File ID: {doc.id}
            </span>
          </div>

          <div className="divide-y divide-slate-800/50 text-xs">
            <div className="py-3 flex justify-between">
              <span className="text-slate-500 font-semibold">File Size:</span>
              <span className="text-slate-300 font-medium">{formatFileSize(doc.file_size)}</span>
            </div>
            <div className="py-3 flex justify-between">
              <span className="text-slate-500 font-semibold">Format:</span>
              <span className="text-slate-300 font-medium">{doc.mime_type.split("/")[1]?.toUpperCase() || "PDF"}</span>
            </div>
            <div className="py-3 flex justify-between">
              <span className="text-slate-500 font-semibold">Category:</span>
              <span className="text-indigo-400 font-bold">{doc.category || "Processing..."}</span>
            </div>
            {doc.category && (
              <div className="py-3 flex justify-between">
                <span className="text-slate-500 font-semibold">Confidence:</span>
                <span className="text-slate-300 font-medium">{(doc.confidence_score * 100).toFixed(0)}%</span>
              </div>
            )}
          </div>

          <a
            href={`${apiBaseUrl}/documents/${doc.id}/download`}
            download
            className="w-full text-center py-2.5 bg-slate-850 hover:bg-slate-800 border border-slate-700 hover:border-slate-600 rounded-xl text-xs font-bold text-slate-200 block transition-all duration-300"
          >
            Download Original File
          </a>
        </div>

        {/* Right Side: Interactive Workspace */}
        <div className="lg:col-span-2 space-y-6">
          {/* Tab Navigation */}
          <div className="flex border-b border-slate-800/80">
            <button
              onClick={() => setActiveTab("summary")}
              disabled={!isCompleted}
              className={`pb-4 px-6 text-sm font-semibold border-b-2 transition-all duration-300 ${
                activeTab === "summary"
                  ? "border-indigo-500 text-indigo-400"
                  : isCompleted
                  ? "border-transparent text-slate-400 hover:text-slate-200"
                  : "border-transparent text-slate-600 cursor-not-allowed"
              }`}
            >
              AI Summary
            </button>
            <button
              onClick={() => setActiveTab("extraction")}
              disabled={!isCompleted}
              className={`pb-4 px-6 text-sm font-semibold border-b-2 transition-all duration-300 ${
                activeTab === "extraction"
                  ? "border-indigo-500 text-indigo-400"
                  : isCompleted
                  ? "border-transparent text-slate-400 hover:text-slate-200"
                  : "border-transparent text-slate-600 cursor-not-allowed"
              }`}
            >
              Extracted Metadata
            </button>
            <button
              onClick={() => setActiveTab("chat")}
              disabled={!isCompleted}
              className={`pb-4 px-6 text-sm font-semibold border-b-2 transition-all duration-300 ${
                activeTab === "chat"
                  ? "border-indigo-500 text-indigo-400"
                  : isCompleted
                  ? "border-transparent text-slate-400 hover:text-slate-200"
                  : "border-transparent text-slate-600 cursor-not-allowed"
              }`}
            >
              Document Chat
            </button>
          </div>

          {/* Tab Panel Content */}
          <div className="glass-panel p-6 rounded-2xl min-h-[400px]">
            {isProcessing && (
              <div className="h-[350px] flex flex-col items-center justify-center text-center">
                <Loader size={32} className="text-amber-500 animate-spin mb-4" />
                <h3 className="text-slate-300 font-bold text-sm">Processing Document Pipeline</h3>
                <p className="text-[10px] text-slate-500 mt-1 max-w-sm">
                  We are parsing text, running OCR, running document classification, generating summaries, and updating embeddings. This usually takes 5-15 seconds.
                </p>
              </div>
            )}
            
            {doc.status === "Failed" && (
              <div className="h-[350px] flex flex-col items-center justify-center text-center">
                <XCircle size={40} className="text-red-500 mb-4" />
                <h3 className="text-slate-300 font-bold text-sm">Processing Pipeline Failed</h3>
                <p className="text-red-400 text-xs mt-2 max-w-md bg-red-950/20 p-3 rounded-lg border border-red-900/30">
                  {doc.error_message || "An unknown error occurred during text extraction."}
                </p>
              </div>
            )}

            {isCompleted && (
              <div className="animate-fade-in">
                {/* 1. SUMMARY TAB */}
                {activeTab === "summary" && summary && (
                  <div className="space-y-6">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Brain size={14} className="text-indigo-400" />
                        Executive Summary
                      </h3>
                      <p className="text-slate-200 text-xs leading-relaxed">{summary.summary}</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Key Takeaways */}
                      <div>
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                          <CheckCircle size={12} className="text-indigo-400" />
                          Key Takeaways
                        </h4>
                        <ul className="space-y-2 text-xs text-slate-300 list-disc list-inside">
                          {summary.key_points.map((pt, idx) => (
                            <li key={idx} className="leading-relaxed">{pt}</li>
                          ))}
                        </ul>
                      </div>

                      {/* Action Items */}
                      <div>
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                          <ListTodo size={12} className="text-indigo-400" />
                          Action Items
                        </h4>
                        {summary.action_items.length === 0 ? (
                          <p className="text-slate-500 text-xs italic">No specific action items found.</p>
                        ) : (
                          <ul className="space-y-2 text-xs text-slate-300 list-none">
                            {summary.action_items.map((act, idx) => (
                              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                                <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shrink-0 mt-1.5"></span>
                                {act}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Timeline of Important Dates */}
                    {summary.important_dates.length > 0 && (
                      <div>
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                          <Calendar size={12} className="text-indigo-400" />
                          Timeline of Dates
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {summary.important_dates.map((dt, idx) => (
                            <div key={idx} className="p-3 bg-[#070b13] border border-slate-800/80 rounded-xl flex flex-col">
                              <span className="text-xs font-bold text-indigo-400">{dt.date}</span>
                              <span className="text-[10px] text-slate-400 mt-0.5">{dt.description}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. EXTRACTION TAB */}
                {activeTab === "extraction" && extraction && (
                  <div className="space-y-6">
                    <h3 className="text-sm font-extrabold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-indigo-400" />
                      Structured Metadata schema ({doc.category})
                    </h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {Object.entries(extraction).map(([key, val]) => {
                        const formattedKey = key
                          .split("_")
                          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                          .join(" ");

                        // Handle arrays or objects
                        let displayVal = "";
                        if (Array.isArray(val)) {
                          displayVal = val.join(", ");
                        } else if (typeof val === "object" && val !== null) {
                          displayVal = JSON.stringify(val);
                        } else {
                          displayVal = val === null || val === undefined ? "-" : String(val);
                          // Prefix dollar sign for invoice total
                          if (key === "total_amount" && typeof val === "number") {
                            displayVal = `$${val.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
                          }
                          if (key === "tax" && typeof val === "number") {
                            displayVal = `$${val.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
                          }
                        }

                        return (
                          <div key={key} className="p-4 bg-[#070b13] border border-slate-800/80 rounded-xl space-y-1">
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                              {formattedKey}
                            </span>
                            <span className="text-xs font-semibold text-slate-200 block break-words">
                              {displayVal}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. CHAT TAB */}
                {activeTab === "chat" && (
                  <div className="flex flex-col h-[400px] justify-between">
                    {/* Message Box */}
                    <div className="flex-1 overflow-y-auto space-y-4 pr-2 mb-4 scrollbar-thin">
                      {chatMessages.map((msg, idx) => (
                        <div
                          key={idx}
                          className={`flex items-start gap-3 text-xs max-w-[85%] ${
                            msg.role === "user" ? "ml-auto flex-row-reverse" : ""
                          }`}
                        >
                          {/* Profile Avatar */}
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border text-[10px] font-bold ${
                              msg.role === "user"
                                ? "bg-slate-800 border-slate-700 text-slate-300"
                                : "bg-indigo-600 border-indigo-500 text-white"
                            }`}
                          >
                            {msg.role === "user" ? "ME" : "AI"}
                          </div>

                          <div className="space-y-2">
                            {/* Message Bubble */}
                            <div
                              className={`p-3 rounded-2xl leading-relaxed whitespace-pre-line ${
                                msg.role === "user"
                                  ? "bg-indigo-600 text-white rounded-tr-none"
                                  : "bg-[#070b13] border border-slate-800 text-slate-200 rounded-tl-none"
                              }`}
                            >
                              {msg.content}
                            </div>

                            {/* Citations Overlay */}
                            {msg.citations && msg.citations.length > 0 && (
                              <div className="space-y-1.5 animate-fade-in pl-1">
                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">
                                  References Cited:
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.citations.map((cit, cIdx) => (
                                    <div
                                      key={cIdx}
                                      className="group relative cursor-help px-2 py-0.5 rounded bg-slate-900 border border-slate-800 hover:border-slate-700 text-[10px] text-slate-400 font-semibold"
                                      title={cit.content_snippet}
                                    >
                                      {cit.document_name} (Page {cit.page_number})
                                      
                                      {/* Dropdown snippet hover */}
                                      <div className="absolute bottom-full left-0 mb-1 hidden group-hover:block z-20 w-64 p-2 bg-[#0d1322] border border-slate-700 rounded shadow-xl text-[10px] text-slate-300 leading-normal">
                                        {cit.content_snippet}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                      {chatLoading && (
                        <div className="flex items-center gap-2 text-slate-500 text-xs italic pl-2">
                          <Loader size={12} className="animate-spin text-indigo-500" />
                          RAG searching embedding space & fetching context...
                        </div>
                      )}
                    </div>

                    {/* Input Bar */}
                    <form onSubmit={handleSendMessage} className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Ask a question about this document... (e.g. What is the total due?)"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        className="flex-1 bg-[#070b13] border border-slate-800/80 focus:border-indigo-500/50 rounded-xl px-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30"
                      />
                      <button
                        type="submit"
                        disabled={chatLoading || !chatInput.trim()}
                        className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center glow-primary disabled:opacity-50 transition-all duration-300 shrink-0"
                      >
                        <Send size={14} />
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
