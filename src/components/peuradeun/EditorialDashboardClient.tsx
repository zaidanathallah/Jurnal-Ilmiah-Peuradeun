"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FilePlus2,
  ClipboardList,
  Upload,
  CheckCircle2,
  UserPlus,
  Send,
  FileDown,
  Sparkles,
  Plus,
  Trash2,
  ExternalLink,
  AlertCircle,
  Eye,
  Mail,
  RefreshCw,
} from "lucide-react";
import { BASE_PATH, SUBMISSION_CHECKLIST } from "@/lib/ojs-constants";
import type { SessionPayload } from "@/lib/auth";
import { EmailLogsTab, UpstreamSyncTab } from "./EditorialOpsTabs";

export interface DashboardIssueOption {
  id: number;
  volume: number;
  number: number;
  year: number;
  title: string;
  isCurrent: boolean;
}

export interface DashboardReviewerOption {
  id: string;
  fullName: string;
  email: string;
  affiliation: string | null;
}

export interface DashboardArticle {
  id: number;
  sourceOrigin?: string;
  upstreamUrl?: string | null;
  title: string;
  subtitle: string | null;
  abstract: string;
  keywords: string;
  section: string;
  status: string;
  doi: string | null;
  pages: string | null;
  issueId: number | null;
  manuscriptName: string | null;
  manuscriptPath: string | null;
  createdAt: string;
  publishedAt: string | null;
  issue: { id: number; title: string; volume: number; number: number; year: number } | null;
  authors: Array<{
    id: number;
    fullName: string;
    email: string | null;
    affiliation: string | null;
    country: string | null;
    isCorresponding: boolean;
  }>;
  galleys: Array<{
    id: number;
    label: string;
    type: string;
    fileName: string | null;
    pageCount: number;
  }>;
  reviews: Array<{
    id: number;
    reviewerId: string;
    status: string;
    recommendation: string | null;
    commentsToAuthor: string | null;
    commentsToEditor: string | null;
    reviewer: { id: string; fullName: string; email: string };
  }>;
  logs: Array<{
    id: number;
    actorName: string | null;
    stage: string;
    action: string;
    notes: string | null;
    createdAt: string;
  }>;
}

interface AuthorRowDraft {
  fullName: string;
  email: string;
  affiliation: string;
  country: string;
  orcid: string;
  isCorresponding: boolean;
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-700 border-gray-300",
  SUBMITTED: "bg-[#eceefc] text-[#0f14b6] border-[#c9cef7]",
  UNDER_REVIEW: "bg-[#fbf3dc] text-[#6b520a] border-[#e7cf86]",
  ACCEPTED: "bg-[#e7f6ee] text-[#17784a] border-[#bfe3cf]",
  REVISION_REQUIRED: "bg-orange-50 text-orange-700 border-orange-300",
  REVISIONS_REQUIRED: "bg-orange-50 text-orange-700 border-orange-300",
  COPYEDITING: "bg-indigo-50 text-indigo-700 border-indigo-300",
  PRODUCTION: "bg-purple-50 text-purple-700 border-purple-300",
  SCHEDULED: "bg-cyan-50 text-cyan-800 border-cyan-300",
  PUBLISHED: "bg-[#e7f6ee] text-[#17784a] border-[#bfe3cf]",
  DECLINED: "bg-[#fdecee] text-[#b4232f] border-[#efb7bd]",
};

export function EditorialDashboardClient({
  session,
  initialArticles,
  issues,
  reviewers,
}: {
  session: SessionPayload;
  initialArticles: DashboardArticle[];
  issues: DashboardIssueOption[];
  reviewers: DashboardReviewerOption[];
}) {
  const router = useRouter();
  const isEditor = [
    "ADMIN",
    "JOURNAL_MANAGER",
    "EDITOR_IN_CHIEF",
    "MANAGING_EDITOR",
    "SECTION_EDITOR",
  ].includes(session.role);
  const canDeleteSubmission = session.role === "ADMIN" || session.role === "EDITOR_IN_CHIEF";

  const [tab, setTab] = useState<"queue" | "wizard" | "emails" | "sync">("queue");
  const [articles, setArticles] = useState<DashboardArticle[]>(initialArticles);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [selectedId, setSelectedId] = useState<number | null>(initialArticles[0]?.id ?? null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Editorial panel state for selected article
  const selectedArticle = articles.find((a) => a.id === selectedId) || null;
  const currentIssue = issues.find((i) => i.isCurrent) || issues[0];

  const [assignReviewerId, setAssignReviewerId] = useState<string>(reviewers[0]?.id || "");
  const [reviewRec, setReviewRec] = useState("ACCEPT");
  const [reviewCommentsAuthor, setReviewCommentsAuthor] = useState("");
  const [reviewCommentsEditor, setReviewCommentsEditor] = useState("");

  const [pubIssueId, setPubIssueId] = useState<number>(currentIssue?.id || 1);
  const [pubPages, setPubPages] = useState("2245-2268");
  const [pubDoi, setPubDoi] = useState("");
  const [pubDate, setPubDate] = useState(new Date().toISOString().slice(0, 10));
  const [pubStamp, setPubStamp] = useState(true);
  const [pubGalleyFile, setPubGalleyFile] = useState<File | null>(null);
  const [stageNote, setStageNote] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DashboardArticle | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const [deletingArticle, setDeletingArticle] = useState(false);

  // 5-Step Author Submission Wizard state
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [wizSection, setWizSection] = useState("Articles");
  const [wizChecks, setWizChecks] = useState<boolean[]>(SUBMISSION_CHECKLIST.map(() => true));
  const [wizCopyright, setWizCopyright] = useState(true);
  const [wizComments, setWizComments] = useState("");
  const [wizFile, setWizFile] = useState<File | null>(null);
  const [wizTitle, setWizTitle] = useState("");
  const [wizSubtitle, setWizSubtitle] = useState("");
  const [wizAbstract, setWizAbstract] = useState("");
  const [wizKeywords, setWizKeywords] = useState("");
  const [wizRefsText, setWizRefsText] = useState("");
  const [wizAuthors, setWizAuthors] = useState<AuthorRowDraft[]>([
    {
      fullName: session.fullName,
      email: session.email,
      affiliation: "",
      country: "Indonesia",
      orcid: "",
      isCorresponding: true,
    },
  ]);
  const [createdArticleId, setCreatedArticleId] = useState<number | null>(null);

  async function reloadQueue(nextSelectId?: number) {
    const res = await fetch("/api/articles?queue=1", { cache: "no-store" });
    const data = await res.json();
    if (data.articles) {
      setArticles(data.articles);
      if (nextSelectId) setSelectedId(nextSelectId);
    }
    router.refresh();
  }

  function selectArticleForEdit(art: DashboardArticle) {
    setSelectedId(art.id);
    const targetIss = issues.find((i) => i.id === art.issueId) || currentIssue;
    if (targetIss) {
      setPubIssueId(targetIss.id);
      setPubDoi(art.doi || `10.26811/jip.v${targetIss.volume}i${targetIss.number}.${art.id}`);
    }
    setPubPages(art.pages || "2245-2268");
    setPubDate(
      art.publishedAt ? art.publishedAt.slice(0, 10) : new Date().toISOString().slice(0, 10)
    );
    setPubGalleyFile(null);
  }

  async function submitWizard() {
    setBusyAction(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append(
        "payload",
        JSON.stringify({
          section: wizSection,
          title: wizTitle,
          subtitle: wizSubtitle || null,
          abstract: wizAbstract,
          keywords: wizKeywords
            .split(/[,;]/)
            .map((k) => k.trim())
            .filter(Boolean),
          referencesText: wizRefsText,
          authors: wizAuthors,
          checklistAccepted: wizChecks.every(Boolean),
          copyrightAccepted: wizCopyright,
          commentsToEditor: wizComments,
          submissionStep: 5,
          submitNow: true,
        })
      );
      if (wizFile) formData.append("file", wizFile);

      const res = await fetch("/api/articles", {
        method: "POST",
        cache: "no-store",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit manuscript");

      setCreatedArticleId(data.article.id);
      setStep(5);
      await reloadQueue(data.article.id);
      const compMsg = data.compression?.summary ? ` [${data.compression.summary}]` : "";
      setFeedback({ type: "ok", msg: `Manuscript #${data.article.id} submitted successfully.${compMsg}` });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to submit manuscript",
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function updateStage(articleId: number, status: string) {
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/articles/${articleId}`, {
        method: "PATCH",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          logAction: `Moved submission to ${status}`,
          logNotes: stageNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update stage");
      setStageNote("");
      await reloadQueue(articleId);
      const em = data.emailNotification;
      const emailSummary = em
        ? em.recipients?.length
          ? ` | Email ${em.status} to ${em.recipients.join(", ")}`
          : ` | Email ${em.status}${em.errorMessage ? ` (${em.errorMessage})` : ""}`
        : "";
      setFeedback({
        type: em?.status === "FAILED" ? "err" : "ok",
        msg: `Submission #${articleId} moved to ${status}.${emailSummary}`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Stage transition failed",
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleConfirmDeleteSubmission() {
    if (!deleteTarget) return;
    setDeletingArticle(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/articles/${deleteTarget.id}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete submission.");
      }

      const deletedId = deleteTarget.id;
      const deletedTitle = deleteTarget.title;
      const remaining = articles.filter((a) => a.id !== deletedId);
      setArticles(remaining);

      const nextArticle =
        remaining.find((a) => (filterStatus === "ALL" ? true : a.status === filterStatus)) ||
        remaining[0] ||
        null;
      if (nextArticle) {
        selectArticleForEdit(nextArticle);
      } else {
        setSelectedId(null);
      }

      setDeleteTarget(null);
      setDeleteConfirmInput("");
      const fileCount = Array.isArray(data.filesRemoved) ? data.filesRemoved.length : 0;
      setFeedback({
        type: "ok",
        msg: `Submission #${deletedId} ("${deletedTitle}") permanently deleted${
          fileCount > 0 ? ` along with ${fileCount} stored file(s)` : ""
        }.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to delete submission",
      });
    } finally {
      setDeletingArticle(false);
    }
  }

  async function handleAssignReviewer(articleId: number) {
    if (!assignReviewerId) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign",
          articleId,
          reviewerId: assignReviewerId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to assign reviewer");
      await reloadQueue(articleId);
      setFeedback({ type: "ok", msg: `Reviewer assigned to submission #${articleId}.` });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Reviewer assignment failed",
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSubmitReview(assignmentId: number, articleId: number) {
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_review",
          assignmentId,
          recommendation: reviewRec,
          commentsToAuthor: reviewCommentsAuthor,
          commentsToEditor: reviewCommentsEditor,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit review");
      setReviewCommentsAuthor("");
      setReviewCommentsEditor("");
      await reloadQueue(articleId);
      setFeedback({ type: "ok", msg: "Peer review evaluation submitted." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Review submission failed",
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handlePublishArticle(articleId: number) {
    setBusyAction(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append(
        "payload",
        JSON.stringify({
          issueId: pubIssueId,
          pages: pubPages,
          doi: pubDoi,
          publishedAt: pubDate,
          addVisualStamp: pubStamp,
        })
      );
      if (pubGalleyFile) {
        formData.append("file", pubGalleyFile);
      }

      const res = await fetch(`/api/articles/${articleId}/publish`, {
        method: "POST",
        cache: "no-store",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Publish failed");
      await reloadQueue(articleId);
      const compMsg = data.compression
        ? ` [Compressed ${data.compression.engine}: ${(data.compression.originalBytes / 1024).toFixed(1)} KB -> ${(data.compression.compressedBytes / 1024).toFixed(1)} KB]`
        : "";
      setFeedback({
        type: "ok",
        msg: `Article #${articleId} published! Now live across Homepage, Current Issue, Search, Feeds & OAI-PMH.${compMsg}`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Publish failed",
      });
    } finally {
      setBusyAction(false);
    }
  }

  const filteredArticles = articles.filter((a) => {
    if (filterStatus === "ALL") return true;
    return a.status === filterStatus;
  });

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="rounded-2xl border-l-4 border-[#c9a227] bg-[#eceefc] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="font-display text-[11px] font-bold uppercase tracking-widest text-[#8a6a0e]">
            OJS 3 Editorial & Submission Workspace · Role: {session.role}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0f14b6] m-0 mt-0.5">
            Welcome, {session.fullName}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("queue")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors ${
              tab === "queue"
                ? "bg-[#0f14b6] text-white"
                : "bg-white text-[#0f14b6] border border-[#c9cef7]"
            }`}
          >
            <ClipboardList size={14} />
            <span>Submissions Queue ({articles.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("wizard");
              setStep(1);
              setCreatedArticleId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors ${
              tab === "wizard"
                ? "bg-[#c9a227] text-[#221864]"
                : "bg-[#0f14b6] text-white hover:bg-[#c9a227] hover:text-[#221864]"
            }`}
          >
            <FilePlus2 size={14} />
            <span>New Submission</span>
          </button>
          {isEditor && (
            <>
              <button
                type="button"
                onClick={() => setTab("emails")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors ${
                  tab === "emails"
                    ? "bg-[#0f14b6] text-white"
                    : "bg-white text-[#0f14b6] border border-[#c9cef7]"
                }`}
              >
                <Mail size={14} />
                <span>Email Logs &amp; Settings</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("sync")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors ${
                  tab === "sync"
                    ? "bg-[#0f14b6] text-white"
                    : "bg-white text-[#0f14b6] border border-[#c9cef7]"
                }`}
              >
                <RefreshCw size={14} />
                <span>Upstream Auto-Sync</span>
              </button>
              <Link
                href={`${BASE_PATH}/manageIssues`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0f14b6] bg-white px-4 py-2 font-display text-xs font-bold text-[#0f14b6] no-underline hover:bg-[#eceefc]"
              >
                <span>Manage Issues</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 font-display text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-[#e7f6ee] border-[#bfe3cf] text-[#17784a]"
              : "bg-[#fdecee] border-[#efb7bd] text-[#b4232f]"
          }`}
        >
          {feedback.type === "ok" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* TAB 1: EDITORIAL QUEUE & WORKFLOW */}
      {tab === "queue" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 font-display text-[11px]">
            {[
              "ALL",
              "SUBMITTED",
              "UNDER_REVIEW",
              "ACCEPTED",
              "REVISION_REQUIRED",
              "COPYEDITING",
              "PRODUCTION",
              "PUBLISHED",
              "DRAFT",
            ].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`rounded-full px-3 py-1 font-bold border transition-colors ${
                  filterStatus === st
                    ? "bg-[#0f14b6] text-white border-[#0f14b6]"
                    : "bg-white text-[#5d5f73] border-[#dcdde6] hover:border-[#0f14b6]"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Queue List */}
            <div className="lg:col-span-5 min-w-0 space-y-2.5">
              {filteredArticles.length === 0 ? (
                <div className="rounded-xl border border-[#e4e2ec] bg-white p-6 text-center text-xs font-display text-[#5d5f73]">
                  No submissions match this filter.
                </div>
              ) : (
                filteredArticles.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => selectArticleForEdit(art)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-all ${
                      selectedId === art.id
                        ? "border-[#0f14b6] bg-[#eceefc]/70 shadow-sm"
                        : "border-[#e4e2ec] bg-white hover:border-[#c9a227]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-display text-[10.5px] font-bold text-[#5d5f73]">
                        #{art.id} · {art.section}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-display text-[10px] font-bold ${
                          STATUS_BADGE[art.status] || "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {art.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="font-display text-[13px] font-bold text-[#0f14b6] line-clamp-2">
                      {art.title}
                    </div>
                    <div className="text-[11.5px] italic text-[#5d5f73] mt-1 truncate">
                      {art.authors.map((a) => a.fullName).join(", ")}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Selected Submission Detail & Editorial Controls */}
            <div className="lg:col-span-7 min-w-0">
              {selectedArticle ? (
                <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-5 shadow-sm min-w-0">
                  <div className="border-b border-[#e4e2ec] pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="font-display text-xs font-bold text-[#8a6a0e] uppercase">
                        Submission #{selectedArticle.id}
                      </span>
                      <div className="flex items-center gap-2">
                        {selectedArticle.status === "PUBLISHED" && (
                          <Link
                            href={`${BASE_PATH}/article/view/${selectedArticle.id}`}
                            className="inline-flex items-center gap-1 rounded-full bg-[#e7f6ee] px-3 py-1 font-display text-[11px] font-bold text-[#17784a] no-underline hover:underline"
                          >
                            <ExternalLink size={12} />
                            <span>View Live Article</span>
                          </Link>
                        )}
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-display text-[11px] font-bold ${
                            STATUS_BADGE[selectedArticle.status] || ""
                          }`}
                        >
                          {selectedArticle.status}
                        </span>
                      </div>
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#0f14b6] m-0">
                      {selectedArticle.title}
                    </h2>
                    <p className="text-xs italic text-[#5d5f73] mt-1 mb-0">
                      {selectedArticle.authors.map((a) => a.fullName).join(", ")}
                    </p>
                  </div>

                  {/* Abstract & Files */}
                  <div className="space-y-2 text-xs">
                    <div className="font-display font-bold uppercase text-[#5d5f73]">Abstract</div>
                    <p className="text-[13px] leading-relaxed text-[#1d1d2b] bg-[#f7f7fd] p-3 rounded-xl m-0">
                      {selectedArticle.abstract || "No abstract provided."}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1 font-display">
                      {selectedArticle.manuscriptName && (
                        <span className="rounded-lg bg-[#eceefc] px-2.5 py-1 text-[#0f14b6] font-semibold">
                          Manuscript: {selectedArticle.manuscriptName}
                        </span>
                      )}
                      {selectedArticle.galleys
                        .filter((g) => g.type === "PDF")
                        .map((g) => (
                          <Link
                            key={g.id}
                            href={`${BASE_PATH}/article/view/${selectedArticle.id}/${g.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0f14b6] px-2.5 py-1 text-white font-bold no-underline hover:bg-[#c9a227] hover:text-[#221864]"
                          >
                            <Eye size={12} />
                            <span>Preview Galley ({g.pageCount}p)</span>
                          </Link>
                        ))}
                    </div>
                  </div>

                  {/* Workflow Stage Controls (Editors) */}
                  {isEditor && (
                    <div className="rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-4 space-y-3 min-w-0">
                      <div className="font-display text-xs font-bold uppercase tracking-wider text-[#0f14b6]">
                        Editorial Stage Transitions
                      </div>
                      <input
                        type="text"
                        value={stageNote}
                        onChange={(e) => setStageNote(e.target.value)}
                        placeholder="Optional note to author (included in stage notification email)..."
                        maxLength={1000}
                        className="w-full rounded-lg border border-[#dcdde6] bg-white px-2.5 py-1.5 font-display text-xs text-[#1d1d2b]"
                      />
                      <div className="flex flex-wrap gap-1.5 font-display text-[11px]">
                        {[
                          ["UNDER_REVIEW", "Send to Review"],
                          ["REVISION_REQUIRED", "Request Revisions"],
                          ["ACCEPTED", "Accept Submission"],
                          ["COPYEDITING", "Move to Copyediting"],
                          ["PRODUCTION", "Send to Production"],
                          ["DECLINED", "Decline"],
                        ].map(([st, label]) => (
                          <button
                            key={st}
                            type="button"
                            disabled={busyAction}
                            onClick={() => updateStage(selectedArticle.id, st)}
                            className="rounded-full border border-[#c9cef7] bg-white px-3 py-1 font-bold text-[#0f14b6] hover:bg-[#0f14b6] hover:text-white transition-colors"
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {/* Assign Reviewer */}
                      {reviewers.length > 0 && (
                        <div className="pt-2 border-t border-[#e4e2ec] flex flex-col sm:flex-row gap-2 items-stretch sm:items-center min-w-0">
                          <select
                            value={assignReviewerId}
                            onChange={(e) => setAssignReviewerId(e.target.value)}
                            className="w-full max-w-full min-w-0 flex-1 rounded-lg border border-[#dcdde6] bg-white px-2.5 py-1.5 font-display text-xs"
                          >
                            {reviewers.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.fullName} ({r.email})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleAssignReviewer(selectedArticle.id)}
                            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0f14b6] px-4 py-1.5 font-display text-xs font-bold text-white hover:bg-[#c9a227] hover:text-[#221864]"
                          >
                            <UserPlus size={13} />
                            <span>Assign Reviewer</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Peer Reviews List & Reviewer Evaluation Form */}
                  {selectedArticle.reviews.length > 0 && (
                    <div className="rounded-xl border border-[#e4e2ec] p-4 space-y-3">
                      <div className="font-display text-xs font-bold uppercase tracking-wider text-[#0f14b6]">
                        Peer Review Evaluations ({selectedArticle.reviews.length})
                      </div>
                      {selectedArticle.reviews.map((rev) => {
                        const isMine = rev.reviewerId === session.userId || isEditor;
                        return (
                          <div
                            key={rev.id}
                            className="rounded-lg border border-[#e4e2ec] bg-[#fafafe] p-3 text-xs space-y-2"
                          >
                            <div className="flex items-center justify-between font-display">
                              <strong>{rev.reviewer.fullName}</strong>
                              <span className="rounded-full bg-[#eceefc] px-2 py-0.5 text-[10.5px] font-bold text-[#0f14b6]">
                                {rev.status} {rev.recommendation ? `· ${rev.recommendation}` : ""}
                              </span>
                            </div>
                            {rev.commentsToAuthor && (
                              <p className="m-0 text-[#3c3e52]">{rev.commentsToAuthor}</p>
                            )}
                            {rev.status !== "COMPLETED" && isMine && (
                              <div className="pt-2 border-t border-[#e4e2ec] space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <select
                                    value={reviewRec}
                                    onChange={(e) => setReviewRec(e.target.value)}
                                    className="rounded-lg border border-[#dcdde6] bg-white px-2.5 py-1.5 font-display text-xs"
                                  >
                                    <option value="ACCEPT">Accept Submission</option>
                                    <option value="MINOR_REVISION">Minor Revisions Required</option>
                                    <option value="MAJOR_REVISION">Major Revisions Required</option>
                                    <option value="DECLINE">Decline Submission</option>
                                  </select>
                                </div>
                                <textarea
                                  rows={2}
                                  placeholder="Comments to author..."
                                  value={reviewCommentsAuthor}
                                  onChange={(e) => setReviewCommentsAuthor(e.target.value)}
                                  className="w-full rounded-lg border border-[#dcdde6] px-2.5 py-1.5 text-xs"
                                />
                                <textarea
                                  rows={2}
                                  placeholder="Confidential comments to editor..."
                                  value={reviewCommentsEditor}
                                  onChange={(e) => setReviewCommentsEditor(e.target.value)}
                                  className="w-full rounded-lg border border-[#dcdde6] px-2.5 py-1.5 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() =>
                                    handleSubmitReview(rev.id, selectedArticle.id)
                                  }
                                  className="rounded-full bg-[#17784a] px-4 py-1.5 font-display text-xs font-bold text-white hover:opacity-90"
                                >
                                  Submit Review Recommendation
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* ONE-CLICK PUBLISH & PDF GALLEY STAMPING (Editors) */}
                  {isEditor && (
                    <div className="rounded-2xl border-2 border-[#c9a227] bg-gradient-to-br from-[#eceefc] to-[#fff] p-4 space-y-3">
                      <div className="flex items-center gap-2 font-display text-sm font-bold text-[#0f14b6]">
                        <Sparkles size={16} className="text-[#c9a227]" />
                        <span>Schedule & Publish Article (Global Auto-Propagation)</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-display text-xs">
                        <div>
                          <label className="block font-bold text-[#1d1d2b] mb-1">
                            Target Issue *
                          </label>
                          <select
                            value={pubIssueId}
                            onChange={(e) => setPubIssueId(Number(e.target.value))}
                            className="w-full rounded-lg border border-[#dcdde6] bg-white px-2.5 py-2 text-xs"
                          >
                            {issues.map((iss) => (
                              <option key={iss.id} value={iss.id}>
                                {iss.title} {iss.isCurrent ? "(Current)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold text-[#1d1d2b] mb-1">
                            Page Range *
                          </label>
                          <input
                            type="text"
                            value={pubPages}
                            onChange={(e) => setPubPages(e.target.value)}
                            placeholder="e.g., 2245-2268"
                            className="w-full rounded-lg border border-[#dcdde6] bg-white px-2.5 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-[#1d1d2b] mb-1">
                            DOI Identifier
                          </label>
                          <input
                            type="text"
                            value={pubDoi}
                            onChange={(e) => setPubDoi(e.target.value)}
                            placeholder="10.26811/jip.v14i3.xxxx"
                            className="w-full rounded-lg border border-[#dcdde6] bg-white px-2.5 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-[#1d1d2b] mb-1">
                            Publication Date
                          </label>
                          <input
                            type="date"
                            value={pubDate}
                            onChange={(e) => setPubDate(e.target.value)}
                            className="w-full rounded-lg border border-[#dcdde6] bg-white px-2.5 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="font-display text-xs space-y-2">
                        <label className="block font-bold text-[#1d1d2b]">
                          Upload Final PDF Galley (optional if manuscript PDF already uploaded)
                        </label>
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          onChange={(e) => setPubGalleyFile(e.target.files?.[0] || null)}
                          className="block w-full text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#0f14b6] file:px-3 file:py-1.5 file:font-bold file:text-white hover:file:bg-[#c9a227] hover:file:text-[#221864]"
                        />

                        <label className="flex items-center gap-2 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={pubStamp}
                            onChange={(e) => setPubStamp(e.target.checked)}
                          />
                          <span className="font-semibold text-[#1d1d2b]">
                            Auto-Stamp Issue Volume, Pages, DOI &amp; Published Date onto PDF Galley
                          </span>
                        </label>
                      </div>

                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handlePublishArticle(selectedArticle.id)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#0f14b6] py-2.5 px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#c9a227] hover:text-[#221864] transition-colors disabled:opacity-60"
                      >
                        <FileDown size={15} />
                        <span>{busyAction ? "Publishing & Propagating..." : "Publish Article"}</span>
                      </button>
                    </div>
                  )}

                  {/* Audit Log */}
                  {(selectedArticle.logs?.length ?? 0) > 0 && (
                    <div className="border-t border-[#e4e2ec] pt-3">
                      <div className="font-display text-[11px] font-bold uppercase tracking-wider text-[#5d5f73] mb-2">
                        Editorial History
                      </div>
                      <div className="space-y-1 max-h-40 overflow-y-auto text-[11.5px] font-display">
                        {(selectedArticle.logs || []).map((l) => (
                          <div key={l.id} className="flex justify-between gap-2 text-[#3c3e52]">
                            <span>
                              <strong>{l.actorName || "System"}</strong>: {l.action}
                              {l.notes ? ` (${l.notes})` : ""}
                            </span>
                            <span className="text-[#5d5f73] flex-none">
                              {l.createdAt.slice(0, 10)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Danger Zone (Strictly ADMIN / EDITOR_IN_CHIEF) */}
                  {canDeleteSubmission && (
                    <div className="rounded-xl border border-[#efb7bd] bg-[#fdecee]/60 p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-display text-xs font-bold uppercase tracking-wider text-[#b4232f]">
                            Danger Zone
                          </div>
                          <p className="m-0 text-[11.5px] text-[#5d5f73] leading-relaxed">
                            Permanently remove submission #{selectedArticle.id}, associated database
                            records (authors, reviews, galleys, logs), and stored manuscript/galley
                            files. EmailLog history is preserved.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction || deletingArticle}
                          onClick={() => {
                            setDeleteConfirmInput("");
                            setDeleteTarget(selectedArticle);
                          }}
                          className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#b4232f] bg-[#b4232f] px-4 py-1.5 font-display text-xs font-bold text-white hover:bg-[#8e1a24] transition-colors disabled:opacity-60"
                        >
                          <Trash2 size={13} />
                          <span>Hapus Submission</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-[#e4e2ec] bg-white p-8 text-center text-sm font-display text-[#5d5f73]">
                  Select a submission from the queue or click &ldquo;New Submission&rdquo; to submit a manuscript.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 5-STEP OJS AUTHOR SUBMISSION WIZARD */}
      {tab === "wizard" && (
        <div className="rounded-2xl border border-[#e4e2ec] bg-white p-6 space-y-6 shadow-sm">
          {/* Stepper */}
          <div className="grid grid-cols-5 gap-2 font-display text-[11px]">
            {[
              [1, "1. Start"],
              [2, "2. Upload"],
              [3, "3. Metadata"],
              [4, "4. Confirmation"],
              [5, "5. Next Steps"],
            ].map(([n, label]) => (
              <div
                key={n}
                className={`rounded-xl px-3 py-2 text-center font-bold border ${
                  step === n
                    ? "bg-[#0f14b6] text-white border-[#0f14b6]"
                    : step > Number(n)
                      ? "bg-[#e7f6ee] text-[#17784a] border-[#bfe3cf]"
                      : "bg-[#f7f7fd] text-[#5d5f73] border-[#e4e2ec]"
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block font-display text-xs font-bold text-[#1d1d2b] mb-1">
                  Journal Section
                </label>
                <select
                  value={wizSection}
                  onChange={(e) => setWizSection(e.target.value)}
                  className="rounded-xl border border-[#dcdde6] px-3 py-2 font-display text-xs bg-white"
                >
                  <option value="Articles">Articles</option>
                  <option value="Review Articles">Review Articles</option>
                </select>
              </div>

              <div>
                <div className="font-display text-xs font-bold text-[#0f14b6] uppercase mb-2">
                  Submission Requirements Checklist
                </div>
                <div className="space-y-2">
                  {SUBMISSION_CHECKLIST.map((item, idx) => (
                    <label
                      key={idx}
                      className="flex items-start gap-2.5 rounded-xl border border-[#e4e2ec] p-3 text-xs cursor-pointer hover:bg-[#f7f7fd]"
                    >
                      <input
                        type="checkbox"
                        checked={wizChecks[idx]}
                        onChange={(e) => {
                          const next = [...wizChecks];
                          next[idx] = e.target.checked;
                          setWizChecks(next);
                        }}
                        className="mt-0.5"
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-[#c9a227] bg-[#f7efd2]/50 p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={wizCopyright}
                  onChange={(e) => setWizCopyright(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Yes, I agree to abide by the copyright &amp; Creative Commons Attribution-ShareAlike 4.0 (CC-BY-SA) terms and Privacy Statement.
                </span>
              </label>

              <div>
                <label className="block font-display text-xs font-bold text-[#1d1d2b] mb-1">
                  Comments for the Editor (Optional)
                </label>
                <textarea
                  rows={2}
                  value={wizComments}
                  onChange={(e) => setWizComments(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!wizChecks.every(Boolean) || !wizCopyright}
                  onClick={() => setStep(2)}
                  className="rounded-full bg-[#0f14b6] px-6 py-2.5 font-display text-xs font-bold text-white hover:bg-[#c9a227] hover:text-[#221864] disabled:opacity-50"
                >
                  Save and Continue &rarr;
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-dashed border-[#c9cef7] bg-[#f7f7fd] p-8 text-center">
                <Upload size={28} className="mx-auto text-[#0f14b6] mb-2" />
                <div className="font-display text-sm font-bold text-[#0f14b6]">
                  Upload Submission File (PDF / DOCX — max 10 MB, auto-compressed)
                </div>
                <p className="text-xs text-[#5d5f73] mt-1 mb-4">
                  Uploaded PDF/DOCX manuscripts are streamed &amp; auto-compressed while keeping vector text sharp for search and PDF Galley stamping.
                </p>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.tex,application/pdf"
                  onChange={(e) => setWizFile(e.target.files?.[0] || null)}
                  className="mx-auto block text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#0f14b6] file:px-4 file:py-2 file:font-bold file:text-white"
                />
                {wizFile && (
                  <div className="mt-3 inline-block rounded-full bg-[#e7f6ee] px-4 py-1 font-display text-xs font-bold text-[#17784a]">
                    Selected: {wizFile.name} ({Math.round(wizFile.size / 1024)} KB)
                  </div>
                )}
              </div>

              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-full border border-[#dcdde6] px-5 py-2 font-display text-xs font-bold text-[#5d5f73]"
                >
                  &larr; Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-full bg-[#0f14b6] px-6 py-2.5 font-display text-xs font-bold text-white hover:bg-[#c9a227] hover:text-[#221864]"
                >
                  Save and Continue &rarr;
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4 font-display text-xs">
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Article Title *</label>
                <input
                  type="text"
                  required
                  value={wizTitle}
                  onChange={(e) => setWizTitle(e.target.value)}
                  placeholder="Full title of your research article..."
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>

              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Subtitle (Optional)</label>
                <input
                  type="text"
                  value={wizSubtitle}
                  onChange={(e) => setWizSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>

              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Abstract *</label>
                <textarea
                  rows={5}
                  required
                  value={wizAbstract}
                  onChange={(e) => setWizAbstract(e.target.value)}
                  placeholder="Paste structured abstract..."
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>

              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">
                  Keywords (comma-separated) *
                </label>
                <input
                  type="text"
                  value={wizKeywords}
                  onChange={(e) => setWizKeywords(e.target.value)}
                  placeholder="e.g., Islamic Banking, Economic Growth, ARDL, Indonesia, Malaysia"
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>

              {/* Contributors */}
              <div className="space-y-2 rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase text-[#0f14b6]">
                    List of Contributors / Authors
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setWizAuthors([
                        ...wizAuthors,
                        {
                          fullName: "",
                          email: "",
                          affiliation: "",
                          country: "Indonesia",
                          orcid: "",
                          isCorresponding: false,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#0f14b6] px-3 py-1 text-[11px] font-bold text-white"
                  >
                    <Plus size={12} />
                    <span>Add Author</span>
                  </button>
                </div>

                {wizAuthors.map((au, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-5 gap-2 rounded-lg bg-white p-2.5 border border-[#e4e2ec]"
                  >
                    <input
                      type="text"
                      placeholder="Full Name *"
                      value={au.fullName}
                      onChange={(e) => {
                        const next = [...wizAuthors];
                        next[idx].fullName = e.target.value;
                        setWizAuthors(next);
                      }}
                      className="rounded border border-[#dcdde6] px-2 py-1.5 text-xs font-sans"
                    />
                    <input
                      type="email"
                      placeholder="Email"
                      value={au.email}
                      onChange={(e) => {
                        const next = [...wizAuthors];
                        next[idx].email = e.target.value;
                        setWizAuthors(next);
                      }}
                      className="rounded border border-[#dcdde6] px-2 py-1.5 text-xs font-sans"
                    />
                    <input
                      type="text"
                      placeholder="Affiliation *"
                      value={au.affiliation}
                      onChange={(e) => {
                        const next = [...wizAuthors];
                        next[idx].affiliation = e.target.value;
                        setWizAuthors(next);
                      }}
                      className="sm:col-span-2 rounded border border-[#dcdde6] px-2 py-1.5 text-xs font-sans"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1 text-[10.5px]">
                        <input
                          type="checkbox"
                          checked={au.isCorresponding}
                          onChange={(e) => {
                            const next = [...wizAuthors];
                            next[idx].isCorresponding = e.target.checked;
                            setWizAuthors(next);
                          }}
                        />
                        <span>Corresp.</span>
                      </label>
                      {wizAuthors.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setWizAuthors(wizAuthors.filter((_, i) => i !== idx))
                          }
                          className="text-[#b4232f]"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">
                  References (one reference per line; DOI links automatically detected)
                </label>
                <textarea
                  rows={5}
                  value={wizRefsText}
                  onChange={(e) => setWizRefsText(e.target.value)}
                  placeholder="Author, A. (2025). Title. Journal, 12(1), 1-15. https://doi.org/10.xxxx/yyyy"
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-xs font-sans"
                />
              </div>

              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-full border border-[#dcdde6] px-5 py-2 font-bold text-[#5d5f73]"
                >
                  &larr; Back
                </button>
                <button
                  type="button"
                  disabled={!wizTitle.trim() || !wizAbstract.trim()}
                  onClick={() => setStep(4)}
                  className="rounded-full bg-[#0f14b6] px-6 py-2.5 font-bold text-white hover:bg-[#c9a227] hover:text-[#221864] disabled:opacity-50"
                >
                  Save and Continue &rarr;
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#c9cef7] bg-[#eceefc]/60 p-5 space-y-2 text-xs">
                <div className="font-display text-sm font-bold text-[#0f14b6]">
                  Confirm Submission Summary
                </div>
                <div>
                  <strong>Title:</strong> {wizTitle}
                </div>
                <div>
                  <strong>Section:</strong> {wizSection}
                </div>
                <div>
                  <strong>File:</strong> {wizFile ? wizFile.name : "No file attached"}
                </div>
                <div>
                  <strong>Authors:</strong> {wizAuthors.map((a) => a.fullName).join(", ")}
                </div>
                <div>
                  <strong>Parsed References:</strong>{" "}
                  {wizRefsText.split(/\r?\n/).filter((l) => l.trim()).length} items
                </div>
              </div>

              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-full border border-[#dcdde6] px-5 py-2 font-display text-xs font-bold text-[#5d5f73]"
                >
                  &larr; Back
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={submitWizard}
                  className="inline-flex items-center gap-2 rounded-full bg-[#17784a] px-6 py-2.5 font-display text-xs font-bold text-white hover:opacity-90 disabled:opacity-60"
                >
                  <Send size={14} />
                  <span>{busyAction ? "Submitting..." : "Finish Submission"}</span>
                </button>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="rounded-2xl border border-[#bfe3cf] bg-[#e7f6ee] p-6 text-[#17784a] space-y-3">
              <div className="flex items-center gap-2 font-display text-lg font-bold">
                <CheckCircle2 size={22} />
                <span>Submission Complete!</span>
              </div>
              <p className="text-sm m-0">
                Your manuscript (ID <strong>#{createdArticleId}</strong>) has been received by{" "}
                <strong>Jurnal Ilmiah Peuradeun</strong> and placed into the editorial queue.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTab("queue")}
                  className="rounded-full bg-[#0f14b6] px-5 py-2 font-display text-xs font-bold text-white"
                >
                  Review Submission in Queue
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setWizTitle("");
                    setWizAbstract("");
                    setWizKeywords("");
                    setWizRefsText("");
                    setWizFile(null);
                  }}
                  className="rounded-full border border-[#0f14b6] bg-white px-5 py-2 font-display text-xs font-bold text-[#0f14b6]"
                >
                  Create Another Submission
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* TAB 3: EMAIL LOGS & SETTINGS (Editors) */}
      {tab === "emails" && isEditor && (
        <EmailLogsTab defaultEmail={session.email} onFeedback={setFeedback} />
      )}

      {/* TAB 4: UPSTREAM AUTO-SYNC & STORAGE MONITOR (Editors) */}
      {tab === "sync" && isEditor && <UpstreamSyncTab onFeedback={setFeedback} />}

      {/* Delete Submission Confirmation Modal */}
      {deleteTarget && canDeleteSubmission && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-submission-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#efb7bd] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-display text-[11px] font-bold uppercase tracking-wider text-[#b4232f]">
                  Konfirmasi Penghapusan Permanen
                </div>
                <h3
                  id="delete-submission-title"
                  className="font-display text-lg font-bold text-[#1d1d2b] m-0 mt-1"
                >
                  Hapus Submission #{deleteTarget.id}?
                </h3>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-display text-[10.5px] font-bold ${
                  STATUS_BADGE[deleteTarget.status] || "bg-gray-100 text-gray-700"
                }`}
              >
                {deleteTarget.status}
              </span>
            </div>

            <div className="rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-3.5 text-xs space-y-1">
              <div className="font-display font-bold text-[#0f14b6]">
                #{deleteTarget.id} · {deleteTarget.title}
              </div>
              <div className="text-[#5d5f73]">
                Penulis:{" "}
                {deleteTarget.authors.map((a) => a.fullName).join(", ") || "Tidak tercatat"}
              </div>
            </div>

            {deleteTarget.status === "PUBLISHED" && (
              <div className="rounded-xl border border-[#b4232f]/40 bg-[#fdecee] p-3.5 text-xs text-[#8e1a24] space-y-2">
                <div className="font-display font-bold flex items-center gap-1.5">
                  <AlertCircle size={15} />
                  <span>PERINGATAN EXTRA: Naskah Ini Berstatus PUBLISHED</span>
                </div>
                <p className="m-0 leading-relaxed">
                  Menghapus artikel terbit akan mencabutnya dari halaman Current Issue, Archives,
                  OAI-PMH, dan RSS Feeds serta menghapus file PDF Galley fisik di server.
                </p>
                <label className="block font-display font-semibold pt-1">
                  Ketik ulang ID artikel (<strong>{deleteTarget.id}</strong>) untuk konfirmasi:
                  <input
                    type="text"
                    value={deleteConfirmInput}
                    onChange={(e) => setDeleteConfirmInput(e.target.value)}
                    placeholder={String(deleteTarget.id)}
                    className="mt-1.5 w-full rounded-lg border border-[#efb7bd] bg-white px-3 py-1.5 font-display text-xs text-[#1d1d2b]"
                  />
                </label>
              </div>
            )}

            {deleteTarget.sourceOrigin === "UPSTREAM" && (
              <div className="rounded-xl border border-[#e7cf86] bg-[#fbf3dc] p-3 text-xs text-[#6b520a] leading-relaxed">
                <strong>Catatan Upstream Auto-Sync:</strong> Artikel ini berasal dari sinkronisasi
                upstream (<code>sourceOrigin: UPSTREAM</code>). Apabila dihapus di aplikasi ini
                namun artikel masih ada di sumber asli{" "}
                <code>journal.scadindependent.org</code>, sinkronisasi ulang (manual atau cron) akan
                mengimpor kembali artikel ini secara otomatis.
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingArticle}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmInput("");
                }}
                className="rounded-full border border-[#dcdde6] bg-white px-4 py-2 font-display text-xs font-bold text-[#5d5f73] hover:bg-[#f7f7fd]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  deletingArticle ||
                  (deleteTarget.status === "PUBLISHED" &&
                    deleteConfirmInput.trim() !== String(deleteTarget.id))
                }
                onClick={handleConfirmDeleteSubmission}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#b4232f] px-5 py-2 font-display text-xs font-bold text-white hover:bg-[#8e1a24] disabled:opacity-50"
              >
                <Trash2 size={13} />
                <span>{deletingArticle ? "Menghapus..." : "Hapus Permanen"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
