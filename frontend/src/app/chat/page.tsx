"use client";

import React, { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "../context/AppContext";
import Link from "next/link";
import {
  Send,
  Loader,
  MessageSquare,
  Sparkles,
  FileText,
  CheckSquare,
  Square,
  HelpCircle,
  AlertTriangle,
  FolderOpen,
  ChevronDown,
  ChevronUp
} from "lucide-react";

interface Document {
  id: string;
  name: string;
  file_size: number;
  mime_type: string;
  status: string;
  category: string | null;
  created_at: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  citations?: { document_id: string; document_name: string; page_number: number; content_snippet: string }[];
  source_chunks?: { id: string; document_id: string; document_name: string; page_number: number; content: string; similarity: number }[];
}

export default function ChatWorkspace() {
  const { user, token, apiBaseUrl, selectedDocIds, toggleDocSelection, showToast } = useApp();
  const router = useRouter();
  
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  
  // Chat sessions state
  const [chatSessions, setChatSessions] = useState<{ id: string; title: string; updated_at: string }[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  
  const [chatLoading, setChatLoading] = useState(false);
  const [expandedChunkIdx, setExpandedChunkIdx] = useState<number | null>(null);

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      router.push("/auth");
    }
  }, [user, router]);

  const loadDocuments = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBaseUrl}/documents/list`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.filter((d: Document) => d.status === "Completed"));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDocs(false);
    }
  };

  const loadChatSessions = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBaseUrl}/chat/sessions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setChatSessions(data);
        if (data.length > 0 && !activeSessionId) {
          // Open the most recent session
          setActiveSessionId(data[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadMessages = async (sessId: string) => {
    if (!token) return;
    try {
      setChatLoading(true);
      const res = await fetch(`${apiBaseUrl}/chat/sessions/${sessId}/messages`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
    loadChatSessions();
  }, [token]);

  useEffect(() => {
    if (activeSessionId) {
      loadMessages(activeSessionId);
    } else {
      setChatMessages([]);
    }
  }, [activeSessionId]);

  const handleCreateSession = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBaseUrl}/chat/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ title: "New Conversation" })
      });
      if (res.ok) {
        const data = await res.json();
        setChatSessions([data, ...chatSessions]);
        setActiveSessionId(data.id);
        setChatMessages([
          {
            role: "assistant",
            content: "Hello! I am DocuMind RAG. Choose one or more documents from the sidebar, and ask me anything about their contents!"
          }
        ]);
      }
    } catch (e) {
      showToast("Failed to create conversation.", "error");
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !token) return;

    if (selectedDocIds.length === 0) {
      showToast("Please select at least one document from the sidebar to chat.", "warning");
      return;
    }

    let sessId = activeSessionId;
    if (!sessId) {
      // Create session first
      try {
        const res = await fetch(`${apiBaseUrl}/chat/sessions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ title: "New Conversation" })
        });
        if (res.ok) {
          const data = await res.json();
          setChatSessions([data, ...chatSessions]);
          sessId = data.id;
          setActiveSessionId(data.id);
        } else {
          throw new Error();
        }
      } catch (e) {
        showToast("Failed to create session.", "error");
        return;
      }
    }

    const questionText = chatInput.trim();
    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", content: questionText }]);
    setChatLoading(true);

    try {
      const res = await fetch(`${apiBaseUrl}/chat/sessions/${sessId}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          question: questionText,
          document_ids: selectedDocIds
        })
      });

      if (!res.ok) {
        throw new Error("RAG retrieval query failed.");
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
      
      // Update session title list if it was a default title
      const currentSess = chatSessions.find((s) => s.id === sessId);
      if (currentSess && currentSess.title === "New Conversation") {
        loadChatSessions(); // refresh titles
      }
    } catch (err: any) {
      showToast(err.message || "Failed to process RAG query.", "error");
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 min-h-[80vh] h-[80vh]">
      {/* 1. Left Sidebar: Document Picker & Sessions */}
      <div className="w-full lg:w-72 flex flex-col gap-4 h-full shrink-0">
        {/* Document Picker Panel */}
        <div className="glass-panel p-5 rounded-2xl flex flex-col h-1/2 overflow-hidden">
          <h2 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5 shrink-0">
            <FolderOpen size={14} className="text-indigo-400" />
            RAG Document Scope
          </h2>
          
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
            {loadingDocs ? (
              <div className="py-8 text-center text-slate-500 text-xs">
                <Loader size={16} className="animate-spin mx-auto mb-2 text-indigo-500" />
                Loading documents...
              </div>
            ) : documents.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-[10px]">
                No completed documents found in library. Ingest files in Library page.
              </div>
            ) : (
              documents.map((doc) => {
                const isSelected = selectedDocIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    onClick={() => toggleDocSelection(doc.id)}
                    className={`w-full flex items-start gap-2.5 p-2 rounded-xl text-left text-xs transition-colors border border-transparent ${
                      isSelected
                        ? "bg-indigo-950/20 border-indigo-500/20 text-indigo-300"
                        : "bg-[#070b13] hover:bg-slate-800/30 text-slate-400"
                    }`}
                  >
                    <span className={`shrink-0 mt-0.5 ${isSelected ? "text-indigo-400" : "text-slate-600"}`}>
                      {isSelected ? <CheckSquare size={14} /> : <Square size={14} />}
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold block truncate text-slate-200 group-hover:text-white">
                        {doc.name}
                      </span>
                      <span className="text-[9px] text-slate-500 uppercase font-bold block mt-0.5">
                        {doc.category || "Unclassified"}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
          
          <div className="border-t border-slate-800/60 pt-3 text-[10px] text-slate-500 font-semibold shrink-0">
            {selectedDocIds.length} file(s) selected for query context.
          </div>
        </div>

        {/* Conversation Sessions Panel */}
        <div className="glass-panel p-5 rounded-2xl flex flex-col h-1/2 overflow-hidden">
          <div className="flex items-center justify-between mb-3 shrink-0">
            <h2 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <MessageSquare size={14} className="text-indigo-400" />
              Conversations
            </h2>
            <button
              onClick={handleCreateSession}
              className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300"
            >
              + New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
            {chatSessions.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-[10px]">
                No chat history found. Start chatting to save!
              </div>
            ) : (
              chatSessions.map((sess) => {
                const isActive = activeSessionId === sess.id;
                return (
                  <button
                    key={sess.id}
                    onClick={() => setActiveSessionId(sess.id)}
                    className={`w-full text-left p-2.5 rounded-xl text-xs transition-colors border block truncate font-medium ${
                      isActive
                        ? "bg-slate-800 border-slate-700 text-slate-100 font-bold"
                        : "bg-[#070b13] border-transparent text-slate-400 hover:bg-slate-800/20"
                    }`}
                  >
                    {sess.title}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Workspace: Chat Shell */}
      <div className="flex-1 glass-panel rounded-2xl flex flex-col h-full overflow-hidden p-6">
        {selectedDocIds.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <AlertTriangle size={40} className="text-amber-500/80 mb-4 animate-bounce" />
            <h2 className="text-slate-200 font-bold text-sm">No Document Context Selected</h2>
            <p className="text-slate-500 text-xs mt-1 max-w-sm">
              Please select one or more documents from the left panel. The RAG chatbot needs source documents to retrieve semantic context and answer without hallucination.
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col h-full justify-between overflow-hidden">
            {/* Conversations history viewport */}
            <div className="flex-1 overflow-y-auto space-y-5 pr-2 pb-6 scrollbar-thin">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-3.5 text-xs max-w-[85%] ${
                    msg.role === "user" ? "ml-auto flex-row-reverse" : ""
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border text-[10px] font-bold ${
                      msg.role === "user"
                        ? "bg-slate-800 border-slate-700 text-slate-300"
                        : "bg-indigo-600 border-indigo-500 text-white glow-primary"
                    }`}
                  >
                    {msg.role === "user" ? "ME" : "AI"}
                  </div>

                  <div className="space-y-3 flex-1 min-w-0">
                    <div
                      className={`p-4 rounded-2xl leading-relaxed whitespace-pre-line text-[13px] ${
                        msg.role === "user"
                          ? "bg-indigo-600 text-white rounded-tr-none"
                          : "bg-[#070b13] border border-slate-800/85 text-slate-200 rounded-tl-none"
                      }`}
                    >
                      {msg.content}
                    </div>

                    {/* RAG Citations */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="space-y-1.5 animate-fade-in pl-1">
                        <span className="text-[9px] font-extrabold text-slate-500 uppercase tracking-widest block">
                          Citations:
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {msg.citations.map((cit, cIdx) => (
                            <div
                              key={cIdx}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-slate-400 font-semibold"
                            >
                              {cit.document_name} (Page {cit.page_number})
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Expandable Source Chunks used (Important RAG Rule) */}
                    {msg.source_chunks && msg.source_chunks.length > 0 && (
                      <div className="border border-slate-800/50 rounded-xl overflow-hidden bg-slate-900/10">
                        <button
                          onClick={() => setExpandedChunkIdx(expandedChunkIdx === idx ? null : idx)}
                          className="w-full flex items-center justify-between p-2.5 text-[10px] font-bold text-slate-500 hover:text-slate-300 transition-colors uppercase tracking-wider"
                        >
                          <span className="flex items-center gap-1">
                            <Sparkles size={11} className="text-indigo-400" />
                            View Retrievable Vector Chunks ({msg.source_chunks.length})
                          </span>
                          {expandedChunkIdx === idx ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>

                        {expandedChunkIdx === idx && (
                          <div className="p-3 bg-[#070b13] border-t border-slate-800/50 space-y-3 divide-y divide-slate-800/40 text-[11px] animate-fade-in max-h-48 overflow-y-auto scrollbar-thin">
                            {msg.source_chunks.map((chunk, chIdx) => (
                              <div key={chIdx} className="pt-2.5 first:pt-0 space-y-1">
                                <div className="flex items-center justify-between text-[9px] text-slate-500 font-bold">
                                  <span>
                                    {chunk.document_name} • Page {chunk.page_number}
                                  </span>
                                  <span className="text-indigo-400 font-semibold">
                                    Similarity: {chunk.similarity ? (chunk.similarity * 100).toFixed(1) : "0.0"}%
                                  </span>
                                </div>
                                <p className="text-slate-300 italic leading-relaxed">
                                  "... {chunk.content} ..."
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              
              {chatLoading && (
                <div className="flex items-center gap-2 text-slate-500 text-xs italic pl-2.5">
                  <Loader size={12} className="animate-spin text-indigo-500" />
                  Retrieving semantically closest text snippets from selected document set...
                </div>
              )}
            </div>

            {/* Question Input form */}
            <form onSubmit={handleSendMessage} className="flex gap-2 border-t border-slate-800/60 pt-4 shrink-0 bg-[#0b0f19]/20">
              <input
                type="text"
                placeholder={`Ask anything about the ${selectedDocIds.length} selected document(s)...`}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 bg-[#070b13] border border-slate-800/80 focus:border-indigo-500/50 rounded-xl px-4 py-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="p-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center glow-primary disabled:opacity-50 transition-all duration-300 shrink-0"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
