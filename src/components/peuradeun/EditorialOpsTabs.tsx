"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Mail,
  Send,
  RefreshCw,
  Database,
  HardDrive,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Cpu,
  ImagePlus,
} from "lucide-react";
import { compressImageFileInBrowser } from "@/lib/client-compress";

interface SmtpSummary {
  configured: boolean;
  mode: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  fromName: string;
  fromEmail: string;
  appBaseUrl: string;
}

interface EmailLogRow {
  id: number;
  articleId: number | null;
  recipients: string;
  subject: string;
  type: string;
  status: string;
  sentAt: string;
  errorMessage: string | null;
  previewUrl: string | null;
}

interface SyncStatusData {
  upstreamBaseUrl: string;
  counts: {
    issuesTotal: number;
    sectionsTotal: number;
    articlesTotal: number;
    upstreamArticles: number;
    localArticles: number;
    authorsTotal: number;
    announcementsTotal: number;
    staticPagesTotal: number;
  };
  storage: {
    pdfCacheBytes: number;
    pdfCacheFiles: number;
    maxCacheBytes: number;
    maxCacheMb: number;
    pureStreamingMode?: boolean;
    localUploadsBytes: number;
    localUploadsFiles: number;
    syncedCoversBytes: number;
    syncedCoversFiles: number;
    uploadedImagesBytes?: number;
    uploadedImagesFiles?: number;
    runtimeRssBytes?: number;
    runtimeRssMb?: number;
    maxRamMb?: number;
  };
  pdfCompressor?: {
    engine: string;
    detail: string;
  };
  logs: Array<{
    id: number;
    mode: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    issuesAdded: number;
    issuesUpdated: number;
    articlesAdded: number;
    articlesUpdated: number;
    announcementsSynced: number;
    staticPagesSynced: number;
    errorMessage: string | null;
  }>;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatKbOrMb(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function EmailLogsTab({
  defaultEmail,
  onFeedback,
}: {
  defaultEmail: string;
  onFeedback: (fb: { type: "ok" | "err"; msg: string } | null) => void;
}) {
  const [smtp, setSmtp] = useState<SmtpSummary | null>(null);
  const [logs, setLogs] = useState<EmailLogRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [testTo, setTestTo] = useState(defaultEmail || "info.jip@scadindependent.com");
  const [loading, setLoading] = useState(true);
  const [sendingTest, setSendingTest] = useState(false);
  const [deletingLogs, setDeletingLogs] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/email/logs?limit=60", { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        setSmtp(data.smtp);
        setLogs(data.logs || []);
        setTotalCount(data.totalCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  async function handleTestEmail(e: React.FormEvent) {
    e.preventDefault();
    setSendingTest(true);
    onFeedback(null);
    try {
      const res = await fetch("/api/emails/test", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testTo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test email failed.");
      await loadLogs();
      onFeedback({
        type: "ok",
        msg: `Test email (${data.result.status}) logged for ${testTo}.${
          data.result.previewUrl ? ` Preview: ${data.result.previewUrl}` : ""
        }`,
      });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to send test email",
      });
    } finally {
      setSendingTest(false);
    }
  }

  async function handleDeleteSingleEmailLog(id: number) {
    setDeletingLogs(true);
    onFeedback(null);
    try {
      const res = await fetch(`/api/email/logs/${id}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus email log.");
      setLogs((prev) => prev.filter((item) => item.id !== id));
      setTotalCount((c) => Math.max(0, c - 1));
      onFeedback({ type: "ok", msg: `Log email #${id} berhasil dihapus dari MySQL.` });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Gagal menghapus log email",
      });
    } finally {
      setDeletingLogs(false);
    }
  }

  async function handleDeleteAllEmailLogs() {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Hapus seluruh riwayat Email Logs di MySQL?")
    ) {
      return;
    }
    setDeletingLogs(true);
    onFeedback(null);
    try {
      const res = await fetch("/api/email/logs", { method: "DELETE", cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus seluruh email log.");
      await loadLogs();
      onFeedback({
        type: "ok",
        msg: `Sebanyak ${data.deletedCount} log email berhasil dihapus permanen dari MySQL.`,
      });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Gagal menghapus log email",
      });
    } finally {
      setDeletingLogs(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* SMTP Config Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-2.5 shadow-sm min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 font-display text-sm font-bold text-[#0f14b6] flex items-center gap-2 min-w-0">
              <Mail size={16} className="text-[#c9a227] shrink-0" />
              <span>SMTP Configuration Status</span>
            </h2>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 font-display text-[10.5px] font-bold border ${
                smtp?.configured
                  ? "bg-[#e7f6ee] text-[#17784a] border-[#bfe3cf]"
                  : "bg-[#fbf3dc] text-[#8a6a0e] border-[#e7cf86]"
              }`}
            >
              {smtp?.configured ? "LIVE SMTP" : "ETHEREAL / LOCAL LOG"}
            </span>
          </div>
          {smtp && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 font-display text-xs bg-[#f7f7fd] p-3.5 rounded-xl min-w-0">
              <div className="min-w-0">
                <span className="text-[#5d5f73] block text-[10px] uppercase font-bold">Host</span>
                <strong className="block break-words [overflow-wrap:anywhere]">
                  {smtp.host}:{smtp.port}
                </strong>
              </div>
              <div className="min-w-0">
                <span className="text-[#5d5f73] block text-[10px] uppercase font-bold">From</span>
                <strong className="block break-words [overflow-wrap:anywhere]">
                  {smtp.fromName} &lt;{smtp.fromEmail}&gt;
                </strong>
              </div>
              <div className="sm:col-span-2 min-w-0">
                <span className="text-[#5d5f73] block text-[10px] uppercase font-bold">APP_BASE_URL</span>
                <strong className="block break-words [overflow-wrap:anywhere]">
                  {smtp.appBaseUrl}
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Test Email Form */}
        <form
          onSubmit={handleTestEmail}
          className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-3 shadow-sm"
        >
          <h2 className="m-0 font-display text-sm font-bold text-[#0f14b6] flex items-center gap-2">
            <Send size={15} className="text-[#c9a227]" />
            <span>Test Kirim Email (OJS Diagnostic)</span>
          </h2>
          <p className="m-0 text-xs text-[#5d5f73]">
            Verify Nodemailer SMTP / Ethereal fallback and inspect the live entry in{" "}
            <code>EmailLog</code> below.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              required
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="recipient@domain.org"
              className="flex-1 rounded-xl border border-[#dcdde6] px-3 py-2 text-xs font-display"
            />
            <button
              type="submit"
              disabled={sendingTest}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0f14b6] px-5 py-2 font-display text-xs font-bold text-white hover:bg-[#c9a227] hover:text-[#221864] disabled:opacity-60"
            >
              <Send size={13} />
              <span>{sendingTest ? "Sending..." : "Test Kirim Email"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Email Logs Table */}
      <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-display text-sm font-bold text-[#0f14b6]">
            Email Delivery Logs ({totalCount} total · auto-pruned max 300)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={deletingLogs || logs.length === 0}
              onClick={handleDeleteAllEmailLogs}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#efb7bd] bg-[#fdecee] px-3 py-1 font-display text-[11px] font-bold text-[#b4232f] hover:bg-[#b4232f] hover:text-white disabled:opacity-50"
            >
              <Trash2 size={12} />
              <span>Hapus Semua Log</span>
            </button>
            <button
              type="button"
              onClick={loadLogs}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c9cef7] px-3 py-1 font-display text-[11px] font-bold text-[#0f14b6] hover:bg-[#eceefc]"
            >
              <RefreshCw size={12} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-display text-xs">
            <thead>
              <tr className="border-y border-[#dcdde6] bg-[#f7f7fd] text-[#0f14b6] uppercase text-[10.5px]">
                <th className="py-2 px-2.5">Sent At</th>
                <th className="py-2 px-2.5">Type</th>
                <th className="py-2 px-2.5">Status</th>
                <th className="py-2 px-2.5">Recipients</th>
                <th className="py-2 px-2.5">Subject</th>
                <th className="py-2 px-2.5">Details / Preview</th>
                <th className="py-2 px-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[#5d5f73]">
                    Loading email logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[#5d5f73]">
                    No emails sent yet. Click &ldquo;Test Kirim Email&rdquo; or submit/publish an article.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="border-b border-[#e4e2ec] hover:bg-[#eceefc]/40">
                    <td className="py-2 px-2.5 whitespace-nowrap text-[#5d5f73]">
                      {new Date(log.sentAt).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="py-2 px-2.5 font-semibold text-[#1d1d2b]">{log.type}</td>
                    <td className="py-2 px-2.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                          log.status === "SENT"
                            ? "bg-[#e7f6ee] text-[#17784a] border-[#bfe3cf]"
                            : log.status === "FAILED"
                              ? "bg-[#fdecee] text-[#b4232f] border-[#efb7bd]"
                              : "bg-[#fbf3dc] text-[#8a6a0e] border-[#e7cf86]"
                        }`}
                      >
                        {log.status === "FAILED" ? <AlertCircle size={10} /> : <CheckCircle2 size={10} />}
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2 px-2.5 max-w-[180px] truncate" title={log.recipients}>
                      {log.recipients}
                    </td>
                    <td className="py-2 px-2.5 max-w-[220px] truncate" title={log.subject}>
                      {log.subject}
                    </td>
                    <td className="py-2 px-2.5 text-[11px] text-[#5d5f73]">
                      {log.previewUrl ? (
                        <a
                          href={log.previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0f14b6] font-bold hover:underline"
                        >
                          <ExternalLink size={11} />
                          <span>Ethereal Preview</span>
                        </a>
                      ) : (
                        <span className="line-clamp-2">{log.errorMessage || "Delivered cleanly"}</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={deletingLogs}
                        onClick={() => handleDeleteSingleEmailLog(log.id)}
                        title="Hapus baris log"
                        className="inline-flex items-center gap-1 rounded-full border border-[#efb7bd] bg-[#fdecee] px-2.5 py-0.5 text-[10.5px] font-bold text-[#b4232f] hover:bg-[#b4232f] hover:text-white disabled:opacity-50"
                      >
                        <Trash2 size={10} />
                        <span>Hapus</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function UpstreamSyncTab({
  onFeedback,
}: {
  onFeedback: (fb: { type: "ok" | "err"; msg: string } | null) => void;
}) {
  const [status, setStatus] = useState<SyncStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [assetKind, setAssetKind] = useState<"banner" | "logo">("banner");
  const [assetResult, setAssetResult] = useState<string | null>(null);

  async function handleUploadEditorialImage(file: File | null) {
    if (!file) return;
    setBusyMode("asset");
    onFeedback(null);
    setAssetResult(null);
    try {
      const pre = await compressImageFileInBrowser(file, {
        maxWidth: 1000,
        targetBytes: 98 * 1024,
      });
      const fd = new FormData();
      fd.append("kind", assetKind);
      fd.append("file", pre.file);
      const res = await fetch("/api/uploads/image", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Image upload failed");
      await loadStatus();
      const summary = `${assetKind.toUpperCase()} optimized -> ${data.image.publicUrl} (${(
        pre.originalBytes / 1024
      ).toFixed(1)} KB -> ${(data.image.compressedBytes / 1024).toFixed(1)} KB WebP, ${data.image.width}x${data.image.height})`;
      setAssetResult(summary);
      onFeedback({ type: "ok", msg: summary });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to upload asset image",
      });
    } finally {
      setBusyMode(null);
    }
  }

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sync/status", { cache: "no-store" });
      const data = await res.json();
      if (res.ok) setStatus(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  async function triggerSync(mode: "incremental" | "full") {
    setBusyMode(mode);
    onFeedback(null);
    try {
      const res = await fetch(`/api/sync/upstream?mode=${mode}`, {
        method: "POST",
        cache: "no-store",
      });
      const data = await res.json();
      await loadStatus();
      if (!res.ok) throw new Error(data.error || "Upstream sync failed");
      const sl = data.syncLog;
      onFeedback({
        type: "ok",
        msg: `${mode.toUpperCase()} Sync (${sl.status}): +${sl.issuesAdded}/~${sl.issuesUpdated} Issues, +${sl.articlesAdded}/~${sl.articlesUpdated} Articles, ${sl.announcementsSynced} Announcements.`,
      });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Sync failed",
      });
    } finally {
      setBusyMode(null);
    }
  }

  async function handleClearCache() {
    setBusyMode("clear");
    onFeedback(null);
    try {
      const res = await fetch("/api/sync/clear-cache", {
        method: "POST",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to clear PDF cache");
      await loadStatus();
      onFeedback({
        type: "ok",
        msg: `Cleared ${data.cleared.deletedFiles} cached upstream PDFs (freed ${formatMb(
          data.cleared.freedBytes
        )}). Local author/editor uploads preserved.`,
      });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Cache clear failed",
      });
    } finally {
      setBusyMode(null);
    }
  }

  async function handleDeleteSingleSyncLog(id: number) {
    setBusyMode(`del-${id}`);
    onFeedback(null);
    try {
      const res = await fetch(`/api/sync/logs/${id}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus sync log.");
      setStatus((prev) =>
        prev ? { ...prev, logs: prev.logs.filter((row) => row.id !== id) } : prev
      );
      onFeedback({ type: "ok", msg: `Sync log #${id} berhasil dihapus dari MySQL.` });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Gagal menghapus sync log",
      });
    } finally {
      setBusyMode(null);
    }
  }

  async function handleDeleteAllSyncLogs() {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Hapus seluruh riwayat Upstream Sync History di MySQL?")
    ) {
      return;
    }
    setBusyMode("del-all");
    onFeedback(null);
    try {
      const res = await fetch("/api/sync/logs?includeStuck=true", {
        method: "DELETE",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus semua sync log.");
      await loadStatus();
      onFeedback({
        type: "ok",
        msg: `Sebanyak ${data.deletedCount} riwayat SyncLog berhasil dihapus dari MySQL.`,
      });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Gagal menghapus semua sync log",
      });
    } finally {
      setBusyMode(null);
    }
  }

  const cachePct =
    status && status.storage.maxCacheBytes > 0
      ? Math.min(
          100,
          Math.round((status.storage.pdfCacheBytes / status.storage.maxCacheBytes) * 100)
        )
      : 0;
  const ramMb = status?.storage.runtimeRssMb ?? 0;
  const maxRamMb = status?.storage.maxRamMb ?? 1024;
  const ramPct = Math.min(100, Math.round((ramMb / Math.max(1, maxRamMb)) * 100));

  return (
    <div className="space-y-4">
      {/* Database & Storage Summary */}
      {status && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-3 shadow-sm">
            <div className="font-display text-sm font-bold text-[#0f14b6] flex items-center gap-2">
              <Database size={16} className="text-[#c9a227]" />
              <span>MySQL Clone Inventory</span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-display text-xs">
              <div className="rounded-xl bg-[#f7f7fd] p-2.5 border border-[#e4e2ec]">
                <span className="text-[10px] uppercase text-[#5d5f73] font-bold block">Issues</span>
                <strong className="text-base text-[#0f14b6]">{status.counts.issuesTotal}</strong>
              </div>
              <div className="rounded-xl bg-[#f7f7fd] p-2.5 border border-[#e4e2ec]">
                <span className="text-[10px] uppercase text-[#5d5f73] font-bold block">Articles</span>
                <strong className="text-base text-[#0f14b6]">{status.counts.articlesTotal}</strong>
                <span className="block text-[10px] text-[#5d5f73]">
                  {status.counts.upstreamArticles} Up / {status.counts.localArticles} Loc
                </span>
              </div>
              <div className="rounded-xl bg-[#f7f7fd] p-2.5 border border-[#e4e2ec]">
                <span className="text-[10px] uppercase text-[#5d5f73] font-bold block">Authors</span>
                <strong className="text-base text-[#0f14b6]">{status.counts.authorsTotal}</strong>
              </div>
              <div className="rounded-xl bg-[#f7f7fd] p-2.5 border border-[#e4e2ec]">
                <span className="text-[10px] uppercase text-[#5d5f73] font-bold block">Sections</span>
                <strong className="text-base text-[#0f14b6]">{status.counts.sectionsTotal}</strong>
              </div>
              <div className="rounded-xl bg-[#f7f7fd] p-2.5 border border-[#e4e2ec]">
                <span className="text-[10px] uppercase text-[#5d5f73] font-bold block">Announce</span>
                <strong className="text-base text-[#0f14b6]">
                  {status.counts.announcementsTotal}
                </strong>
              </div>
              <div className="rounded-xl bg-[#f7f7fd] p-2.5 border border-[#e4e2ec]">
                <span className="text-[10px] uppercase text-[#5d5f73] font-bold block">Pages</span>
                <strong className="text-base text-[#0f14b6]">{status.counts.staticPagesTotal}</strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-3 shadow-sm">
            <div className="font-display text-sm font-bold text-[#0f14b6] flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <HardDrive size={16} className="text-[#c9a227]" />
                <span>Bounded Hosting Storage (&lt;= 1 GB RAM)</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#eceefc] px-2.5 py-0.5 text-[10.5px] font-bold text-[#0f14b6]">
                <Cpu size={11} />
                <span>{status.pdfCompressor?.engine || "Fallback"}</span>
              </span>
            </div>

            <div className="space-y-2.5 font-display text-xs">
              <div>
                <div className="flex justify-between font-bold">
                  <span>Application RAM (RSS)</span>
                  <span className={ramPct > 85 ? "text-[#b4232f]" : "text-[#17784a]"}>
                    {ramMb.toFixed(1)} MB / {maxRamMb} MB ({ramPct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#e7f6ee] overflow-hidden mt-1">
                  <div
                    className={`h-full transition-all ${ramPct > 85 ? "bg-[#b4232f]" : "bg-[#17784a]"}`}
                    style={{ width: `${ramPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#f7f7fd] px-3 py-1.5 border border-[#e4e2ec] text-[11px] flex flex-wrap justify-between items-center gap-2">
                <span className="text-[#5d5f73] whitespace-nowrap">PDF Compressor Engine:</span>
                <strong className="text-[#0f14b6] text-right">
                  {status.pdfCompressor?.detail || status.pdfCompressor?.engine || "Fallback"}
                </strong>
              </div>

              <div>
                <div className="flex justify-between font-bold">
                  <span>On-Demand PDF Cache ({status.storage.pdfCacheFiles} files)</span>
                  <span className="text-[#0f14b6]">
                    {status.storage.maxCacheMb === 0
                      ? "Pure Streaming (0 MB limit)"
                      : `${formatMb(status.storage.pdfCacheBytes)} / ${status.storage.maxCacheMb} MB (${cachePct}%)`}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#eceefc] overflow-hidden mt-1">
                  <div
                    className="h-full bg-[#0f14b6] transition-all"
                    style={{ width: `${cachePct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5 text-[11px] text-[#5d5f73]">
                <div className="rounded-lg bg-[#f7f7fd] px-3 py-1.5 border border-[#e4e2ec]">
                  Local Manuscripts &amp; Galleys ({status.storage.localUploadsFiles} files):{" "}
                  <strong className="text-[#1d1d2b]">
                    {formatKbOrMb(status.storage.localUploadsBytes)}
                  </strong>
                </div>
                <div className="rounded-lg bg-[#f7f7fd] px-3 py-1.5 border border-[#e4e2ec]">
                  Synced Covers ({status.storage.syncedCoversFiles} files):{" "}
                  <strong className="text-[#1d1d2b]">
                    {formatKbOrMb(status.storage.syncedCoversBytes)}
                  </strong>
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-[#c9cef7] bg-[#f7f7fd] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#0f14b6] flex items-center gap-1">
                    <ImagePlus size={12} />
                    <span>Upload Banner / Logo (Auto WebP &lt; 100 KB)</span>
                  </span>
                  <select
                    value={assetKind}
                    onChange={(e) => setAssetKind(e.target.value as "banner" | "logo")}
                    className="rounded border border-[#dcdde6] bg-white px-2 py-0.5 text-[10.5px]"
                  >
                    <option value="banner">Banner (max 1000px)</option>
                    <option value="logo">Logo (max 1000px)</option>
                  </select>
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busyMode !== null}
                  onChange={(e) => handleUploadEditorialImage(e.target.files?.[0] || null)}
                  className="block w-full text-[11px] file:mr-2 file:rounded-full file:border-0 file:bg-[#0f14b6] file:px-3 file:py-1 file:text-[10.5px] file:font-bold file:text-white"
                />
                {assetResult && (
                  <div className="text-[10.5px] font-semibold text-[#17784a] break-all">
                    {assetResult}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => triggerSync("incremental")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0f14b6] px-4 py-2 font-display text-xs font-bold text-white hover:bg-[#c9a227] hover:text-[#221864] disabled:opacity-60"
              >
                <RefreshCw size={13} />
                <span>
                  {busyMode === "incremental" ? "Syncing..." : "Sync Konten Baru (Incremental)"}
                </span>
              </button>
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => triggerSync("full")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0f14b6] bg-white px-4 py-2 font-display text-xs font-bold text-[#0f14b6] hover:bg-[#eceefc] disabled:opacity-60"
              >
                <Database size={13} />
                <span>{busyMode === "full" ? "Full Syncing..." : "Sync Seluruh Arsip (Full Sync)"}</span>
              </button>
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={handleClearCache}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#efb7bd] bg-[#fdecee] px-4 py-2 font-display text-xs font-bold text-[#b4232f] hover:bg-[#b4232f] hover:text-white disabled:opacity-60"
              >
                <Trash2 size={13} />
                <span>{busyMode === "clear" ? "Clearing..." : "Bersihkan Cache PDF Sync"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SyncLog History */}
      <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-display text-sm font-bold text-[#0f14b6]">
            Upstream Sync History (Source: {status?.upstreamBaseUrl || "..."})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyMode !== null || !status || status.logs.length === 0}
              onClick={handleDeleteAllSyncLogs}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#efb7bd] bg-[#fdecee] px-3 py-1 font-display text-[11px] font-bold text-[#b4232f] hover:bg-[#b4232f] hover:text-white disabled:opacity-50"
            >
              <Trash2 size={12} />
              <span>Hapus Semua Log</span>
            </button>
            <button
              type="button"
              onClick={loadStatus}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c9cef7] px-3 py-1 font-display text-[11px] font-bold text-[#0f14b6] hover:bg-[#eceefc]"
            >
              <RefreshCw size={12} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-display text-xs">
            <thead>
              <tr className="border-y border-[#dcdde6] bg-[#f7f7fd] text-[#0f14b6] uppercase text-[10.5px]">
                <th className="py-2 px-2.5">Started</th>
                <th className="py-2 px-2.5">Mode</th>
                <th className="py-2 px-2.5">Status</th>
                <th className="py-2 px-2.5">Issues</th>
                <th className="py-2 px-2.5">Articles</th>
                <th className="py-2 px-2.5">Ann / Pages</th>
                <th className="py-2 px-2.5">Notes</th>
                <th className="py-2 px-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[#5d5f73]">
                    Loading sync logs...
                  </td>
                </tr>
              ) : !status || status.logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[#5d5f73]">
                    No SyncLog records yet. Click Incremental or Full Sync above.
                  </td>
                </tr>
              ) : (
                status.logs.map((l) => (
                  <tr key={l.id} className="border-b border-[#e4e2ec] hover:bg-[#eceefc]/30">
                    <td className="py-2 px-2.5 whitespace-nowrap text-[#5d5f73]">
                      {new Date(l.startedAt).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="py-2 px-2.5 font-bold">{l.mode}</td>
                    <td className="py-2 px-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold border whitespace-nowrap ${
                          l.status === "SUCCESS"
                            ? "bg-[#e7f6ee] text-[#17784a] border-[#bfe3cf]"
                            : l.status === "PARTIAL_SUCCESS"
                              ? "bg-[#fbf3dc] text-[#8a6a0e] border-[#e7cf86]"
                              : l.status === "FAILED"
                                ? "bg-[#fdecee] text-[#b4232f] border-[#efb7bd]"
                                : "bg-[#eceefc] text-[#0f14b6] border-[#c9cef7]"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="py-2 px-2.5">
                      +{l.issuesAdded} / ~{l.issuesUpdated}
                    </td>
                    <td className="py-2 px-2.5">
                      +{l.articlesAdded} / ~{l.articlesUpdated}
                    </td>
                    <td className="py-2 px-2.5">
                      {l.announcementsSynced} ann / {l.staticPagesSynced} pg
                    </td>
                    <td className="py-2 px-2.5 text-[11px] text-[#5d5f73] max-w-[240px] truncate" title={l.errorMessage || ""}>
                      {l.errorMessage || "OK"}
                    </td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyMode !== null}
                        onClick={() => handleDeleteSingleSyncLog(l.id)}
                        title="Hapus baris log"
                        className="inline-flex items-center gap-1 rounded-full border border-[#efb7bd] bg-[#fdecee] px-2.5 py-0.5 text-[10.5px] font-bold text-[#b4232f] hover:bg-[#b4232f] hover:text-white disabled:opacity-50"
                      >
                        <Trash2 size={10} />
                        <span>Hapus</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
