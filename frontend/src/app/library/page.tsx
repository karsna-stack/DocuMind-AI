"use client";

import React, { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "../context/AppContext";
import Link from "next/link";
import {
  Search,
  UploadCloud,
  FileText,
  Trash2,
  Download,
  Filter,
  CheckSquare,
  Square,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ArrowUpDown,
  Eye,
  MessageSquare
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

export default function DocumentLibrary() {
  const { user, token, apiBaseUrl, selectedDocIds, toggleDocSelection, clearDocSelection, showToast } = useApp();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [sortBy, setSortBy] = useState("date-desc"); // date-desc, date-asc, name-asc, size-desc

  // Auto-refresh timer for processing documents
  const [refreshInterval, setRefreshInterval] = useState<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!user) {
      router.push("/auth");
    }
  }, [user, router]);

  const fetchDocuments = async (silent = false) => {
    if (!token) return;
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/documents/list`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error("Failed to fetch library documents.");
      }

      const data = await res.json();
      setDocuments(data);
    } catch (err: any) {
      showToast(err.message || "Failed to load documents.", "error");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [token]);

  // Set up polling interval to check status updates for Processing documents
  useEffect(() => {
    const hasProcessing = documents.some((doc) => doc.status === "Processing" || doc.status === "Uploaded");
    
    if (hasProcessing && !refreshInterval) {
      const interval = setInterval(() => {
        fetchDocuments(true);
      }, 3500); // Poll every 3.5 seconds
      setRefreshInterval(interval);
    } else if (!hasProcessing && refreshInterval) {
      clearInterval(refreshInterval);
      setRefreshInterval(null);
    }

    return () => {
      if (refreshInterval) {
        clearInterval(refreshInterval);
      }
    };
  }, [documents, refreshInterval]);

  const handleFileUpload = async (files: FileList) => {
    if (files.length === 0 || !token) return;
    
    setUploading(true);
    const file = files[0];
    
    // File validation
    const allowedTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
      "image/jpeg",
      "image/png"
    ];
    
    // Check type or extension
    const ext = file.name.split(".").pop()?.toLowerCase();
    const isAllowed = allowedTypes.includes(file.type) || ["pdf", "docx", "txt", "jpg", "jpeg", "png"].includes(ext || "");
    
    if (!isAllowed) {
      showToast("Unsupported file. Upload PDF, DOCX, TXT, JPG, or PNG.", "error");
      setUploading(false);
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast("File size exceeds 15MB limit.", "error");
      setUploading(false);
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      showToast(`Uploading ${file.name}...`, "info");
      const res = await fetch(`${apiBaseUrl}/documents/upload`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || "Upload failed.");
      }

      showToast("Uploaded successfully! Extraction started.", "success");
      fetchDocuments();
    } catch (err: any) {
      showToast(err.message || "Failed to upload file.", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files);
    }
  };

  const handleDelete = async (docId: string) => {
    if (!token) return;
    if (!confirm("Are you sure you want to delete this document? This will remove all summaries, chunks, and embeddings.")) return;

    try {
      const res = await fetch(`${apiBaseUrl}/documents/${docId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!res.ok) {
        throw new Error("Failed to delete document.");
      }

      showToast("Document deleted successfully", "success");
      // Remove from select state if selected
      if (selectedDocIds.includes(docId)) {
        toggleDocSelection(docId);
      }
      setDocuments(documents.filter((d) => d.id !== docId));
    } catch (err: any) {
      showToast(err.message || "Error deleting document.", "error");
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (e) {
      return dateString;
    }
  };

  // Filter & Sort Logic
  const filteredDocuments = documents
    .filter((doc) => {
      const matchesSearch = doc.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === "All" || doc.category === selectedCategory;
      const matchesStatus = selectedStatus === "All" || doc.status === selectedStatus;
      return matchesSearch && matchesCategory && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === "date-desc") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortBy === "date-asc") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === "name-asc") {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "size-desc") {
        return b.file_size - a.file_size;
      }
      return 0;
    });

  const categories = ["All", "Invoice", "Contract", "Report", "Resume", "Form", "Other"];
  const statuses = ["All", "Uploaded", "Processing", "Completed", "Failed"];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl lg:text-3xl font-bold text-slate-100">Document Library</h1>
        <p className="text-slate-400 text-xs mt-1">
          Ingest, organize, index, and manage your text corpuses.
        </p>
      </div>

      {/* Drag & Drop Dropzone */}
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center min-h-[180px] ${
          dragActive
            ? "border-indigo-500 bg-indigo-500/5 text-indigo-300"
            : "border-slate-800 bg-[#0d1424]/40 hover:border-slate-700 hover:bg-[#0d1424]/80 text-slate-400"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={(e) => e.target.files && handleFileUpload(e.target.files)}
        />
        
        {uploading ? (
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-sm font-semibold text-slate-300 mt-4">Uploading and verifying...</p>
            <p className="text-[10px] text-slate-500 mt-1">Please do not refresh the page.</p>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <div className="w-12 h-12 rounded-xl bg-slate-900/60 flex items-center justify-center border border-slate-800 text-indigo-400 mb-4 group-hover:scale-105 transition-transform duration-300">
              <UploadCloud size={24} />
            </div>
            <p className="text-sm font-semibold text-slate-300">
              Drag and drop files here, or <span className="text-indigo-400 hover:underline">browse files</span>
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-2">
              Supports PDF, DOCX, TXT, JPG, PNG (Max 15MB per file)
            </p>
          </div>
        )}
      </div>

      {/* Controls: Search, Filters, Selection Actions */}
      <div className="glass-panel p-4 rounded-xl space-y-4">
        {/* Search, Filter Bar */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Search Input */}
          <div className="relative md:col-span-2">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
              <Search size={16} />
            </span>
            <input
              type="text"
              placeholder="Search document name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#070b13] border border-slate-800/80 focus:border-indigo-500/50 rounded-lg py-2 pl-9 pr-4 text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition-colors"
            />
          </div>

          {/* Sorting */}
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
              <ArrowUpDown size={14} />
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full bg-[#070b13] border border-slate-800/80 focus:border-indigo-500/50 rounded-lg py-2 pl-9 pr-4 text-xs text-slate-300 focus:outline-none appearance-none"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="name-asc">Alphabetical (A-Z)</option>
              <option value="size-desc">Largest Size</option>
            </select>
          </div>

          {/* Selected Action Button */}
          {selectedDocIds.length > 0 && (
            <div className="flex items-center gap-2">
              <Link
                href="/chat"
                className="w-full text-center py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 glow-primary transition-all duration-300"
              >
                <MessageSquare size={14} />
                Chat ({selectedDocIds.length})
              </Link>
              <button
                onClick={clearDocSelection}
                className="px-2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg text-xs font-semibold transition-colors"
                title="Clear Selection"
              >
                Reset
              </button>
            </div>
          )}
        </div>

        {/* Tab Filters (Category & Status) */}
        <div className="flex flex-wrap items-center gap-4 text-xs border-t border-slate-800/40 pt-4">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-semibold">Category:</span>
            <div className="flex items-center gap-1 overflow-x-auto pb-1 max-w-[400px] md:max-w-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    selectedCategory === cat
                      ? "bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 font-semibold"
                      : "bg-[#070b13] border border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-semibold">Status:</span>
            <div className="flex items-center gap-1 overflow-x-auto pb-1 max-w-[400px] md:max-w-none">
              {statuses.map((st) => (
                <button
                  key={st}
                  onClick={() => setSelectedStatus(st)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    selectedStatus === st
                      ? "bg-slate-800 border border-slate-700 text-slate-200 font-semibold"
                      : "bg-[#070b13] border border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Documents Grid / Table */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="mt-4 text-slate-400 text-xs">Loading library catalog...</p>
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="glass-panel py-16 text-center text-slate-500 rounded-2xl">
          <FileText size={40} className="mx-auto mb-3 text-slate-700" />
          <h3 className="text-slate-300 font-bold text-sm">No matching documents</h3>
          <p className="text-xs mt-1">Try clearing filters or search query.</p>
        </div>
      ) : (
        <div className="glass-panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900/40 text-slate-500 border-b border-slate-800/80">
                  <th className="p-4 w-10 text-center font-bold">Select</th>
                  <th className="p-4 font-semibold">Document Name</th>
                  <th className="p-4 font-semibold">Category</th>
                  <th className="p-4 font-semibold">Upload Date</th>
                  <th className="p-4 font-semibold">Status</th>
                  <th className="p-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {filteredDocuments.map((doc) => {
                  const isSelected = selectedDocIds.includes(doc.id);
                  const isCompleted = doc.status === "Completed";
                  return (
                    <tr
                      key={doc.id}
                      className={`hover:bg-slate-800/10 transition-colors group ${
                        isSelected ? "bg-indigo-950/5" : ""
                      }`}
                    >
                      {/* Cross-doc Selection */}
                      <td className="p-4 text-center">
                        {isCompleted ? (
                          <button
                            onClick={() => toggleDocSelection(doc.id)}
                            className={`p-1 rounded transition-colors ${
                              isSelected ? "text-indigo-400" : "text-slate-600 hover:text-slate-400"
                            }`}
                          >
                            {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                          </button>
                        ) : (
                          <span className="text-slate-700 cursor-not-allowed inline-block" title="Wait for processing to select">
                            <Square size={16} />
                          </span>
                        )}
                      </td>

                      {/* Name & Size */}
                      <td className="p-4 font-medium text-slate-200">
                        {isCompleted ? (
                          <Link
                            href={`/document/${doc.id}`}
                            className="hover:text-indigo-400 hover:underline font-semibold block max-w-xs md:max-w-md truncate"
                          >
                            {doc.name}
                          </Link>
                        ) : (
                          <span className="text-slate-400 block max-w-xs md:max-w-md truncate cursor-default">
                            {doc.name}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          {formatFileSize(doc.file_size)} • {doc.mime_type.split("/")[1]?.toUpperCase() || "DOC"}
                        </span>
                      </td>

                      {/* Category & Confidence */}
                      <td className="p-4">
                        {doc.category ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="px-2 py-0.5 rounded-full bg-indigo-950/50 border border-indigo-800/40 text-indigo-300 text-[10px] font-semibold w-max">
                              {doc.category}
                            </span>
                            <span className="text-[9px] text-slate-500 font-bold ml-1">
                              {(doc.confidence_score * 100).toFixed(0)}% confidence
                            </span>
                          </div>
                        ) : doc.status === "Failed" ? (
                          <span className="text-red-500 font-medium flex items-center gap-1">
                            <AlertTriangle size={12} />
                            Extraction error
                          </span>
                        ) : (
                          <span className="text-slate-500 italic">Pending classification</span>
                        )}
                      </td>

                      {/* Upload Date */}
                      <td className="p-4 text-slate-400 font-medium">
                        {formatDate(doc.created_at)}
                      </td>

                      {/* Status */}
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                            doc.status === "Completed"
                              ? "bg-emerald-950/30 border-emerald-500/20 text-emerald-400"
                              : doc.status === "Processing"
                              ? "bg-amber-950/30 border-amber-500/20 text-amber-400 animate-pulse"
                              : doc.status === "Failed"
                              ? "bg-red-950/30 border-red-500/20 text-red-400"
                              : "bg-slate-800/50 border-slate-700/50 text-slate-400"
                          }`}
                        >
                          {doc.status === "Completed" && <CheckCircle size={10} />}
                          {doc.status === "Processing" && <Clock size={10} className="animate-spin" />}
                          {doc.status === "Failed" && <XCircle size={10} />}
                          {doc.status}
                        </span>
                      </td>

                      {/* Action buttons */}
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                          {isCompleted && (
                            <Link
                              href={`/document/${doc.id}`}
                              className="p-1.5 rounded-md bg-[#0a0f1d] border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                              title="View Document Details"
                            >
                              <Eye size={12} />
                            </Link>
                          )}
                          <a
                            href={`${apiBaseUrl}/documents/${doc.id}/download`}
                            download
                            className="p-1.5 rounded-md bg-[#0a0f1d] border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                            title="Download Original file"
                          >
                            <Download size={12} />
                          </a>
                          <button
                            onClick={() => handleDelete(doc.id)}
                            className="p-1.5 rounded-md bg-[#0a0f1d] border border-slate-800 hover:bg-red-950/30 hover:border-red-900/30 text-slate-400 hover:text-red-400 transition-colors"
                            title="Delete file"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
