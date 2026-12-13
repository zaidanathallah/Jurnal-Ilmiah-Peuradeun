"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookPlus, CheckCircle2, Star, Users, ExternalLink } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";

export interface ManagedIssueRow {
  id: number;
  volume: number;
  number: number;
  year: number;
  title: string;
  publishedAt: string | null;
  isPublished: boolean;
  isCurrent: boolean;
  articleCount: number;
}

export interface ManagedUserRow {
  id: string;
  fullName: string;
  email: string;
  affiliation: string | null;
  role: string;
  isActive: boolean;
}

export function ManageIssuesClient({
  initialIssues,
  initialUsers,
}: {
  initialIssues: ManagedIssueRow[];
  initialUsers: ManagedUserRow[];
}) {
  const router = useRouter();
  const [issues, setIssues] = useState(initialIssues);
  const [users, setUsers] = useState(initialUsers);
  const [volume, setVolume] = useState(15);
  const [number, setNumber] = useState(1);
  const [year, setYear] = useState(2027);
  const [title, setTitle] = useState("Vol. 15 No. 1 (2027): Jurnal Ilmiah Peuradeun");
  const [publishedAt, setPublishedAt] = useState("2027-01-31");
  const [isCurrent, setIsCurrent] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function refreshAll() {
    const [issRes, usrRes] = await Promise.all([fetch("/api/issues"), fetch("/api/users")]);
    const issData = await issRes.json();
    const usrData = await usrRes.json();
    if (issData.issues) {
      setIssues(
        issData.issues.map((i: Record<string, unknown>) => ({
          id: Number(i.id),
          volume: Number(i.volume),
          number: Number(i.number),
          year: Number(i.year),
          title: String(i.title),
          publishedAt: i.publishedAt ? String(i.publishedAt) : null,
          isPublished: Boolean(i.isPublished),
          isCurrent: Boolean(i.isCurrent),
          articleCount: Number((i._count as { articles?: number })?.articles || 0),
        }))
      );
    }
    if (usrData.users) setUsers(usrData.users);
    router.refresh();
  }

  async function createIssue(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volume,
          number,
          year,
          title,
          publishedAt,
          isCurrent,
          isPublished: true,
        }),
      });
      if (!res.ok) throw new Error("Failed to create issue");
      setMsg(`Created issue: ${title}`);
      await refreshAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error creating issue");
    } finally {
      setBusy(false);
    }
  }

  async function setCurrentIssue(id: number) {
    setBusy(true);
    await fetch(`/api/issues/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isCurrent: true, isPublished: true }),
    });
    setMsg("Current issue updated across Homepage and Current Issue page.");
    await refreshAll();
    setBusy(false);
  }

  async function updateUserRole(userId: string, role: string) {
    setBusy(true);
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });
    setMsg("User role updated.");
    await refreshAll();
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-l-4 border-[#c9a227] bg-[#eceefc] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0f14b6] m-0">
            Manage Issues & Editorial Users
          </h1>
          <p className="text-xs text-[#5d5f73] font-display mt-1 mb-0">
            Create issues, designate the active Current Issue, and manage OJS 3 editorial roles.
          </p>
        </div>
        <Link
          href={`${BASE_PATH}/submissions`}
          className="rounded-full bg-[#0f14b6] px-4 py-2 font-display text-xs font-bold text-white no-underline hover:bg-[#c9a227] hover:text-[#221864]"
        >
          &larr; Editorial Submissions
        </Link>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#bfe3cf] bg-[#e7f6ee] px-4 py-2.5 font-display text-xs font-semibold text-[#17784a]">
          <CheckCircle2 size={15} />
          <span>{msg}</span>
        </div>
      )}

      {/* Create Issue */}
      <form
        onSubmit={createIssue}
        className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-4 font-display text-xs"
      >
        <div className="flex items-center gap-2 font-bold text-base text-[#0f14b6]">
          <BookPlus size={18} className="text-[#c9a227]" />
          <span>Create New Issue</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block font-bold mb-1">Volume</label>
            <input
              type="number"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full rounded-lg border border-[#dcdde6] px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Number</label>
            <input
              type="number"
              value={number}
              onChange={(e) => setNumber(Number(e.target.value))}
              className="w-full rounded-lg border border-[#dcdde6] px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Year</label>
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-full rounded-lg border border-[#dcdde6] px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Published Date</label>
            <input
              type="date"
              value={publishedAt}
              onChange={(e) => setPublishedAt(e.target.value)}
              className="w-full rounded-lg border border-[#dcdde6] px-2.5 py-1.5"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block font-bold mb-1">Issue Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#dcdde6] px-2.5 py-1.5"
            />
          </div>
          <label className="flex items-center gap-2 pb-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isCurrent}
              onChange={(e) => setIsCurrent(e.target.checked)}
            />
            <span className="font-bold">Set as Current Issue</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-[#0f14b6] px-5 py-2 font-bold text-white hover:bg-[#c9a227] hover:text-[#221864]"
        >
          Create Issue
        </button>
      </form>

      {/* Issue Table */}
      <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-[#0f14b6] m-0">
          Journal Issues ({issues.length})
        </h2>
        <div className="space-y-2">
          {issues.map((iss) => (
            <div
              key={iss.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e2ec] p-3 font-display text-xs"
            >
              <div>
                <div className="font-bold text-[#0f14b6] text-sm">{iss.title}</div>
                <div className="text-[#5d5f73]">
                  {iss.articleCount} articles ·{" "}
                  {iss.publishedAt ? iss.publishedAt.slice(0, 10) : "Unscheduled"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {iss.isCurrent ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f7efd2] px-3 py-1 font-bold text-[#8a6a0e]">
                    <Star size={12} />
                    <span>Current Issue</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setCurrentIssue(iss.id)}
                    className="rounded-full border border-[#0f14b6] px-3 py-1 font-bold text-[#0f14b6] hover:bg-[#0f14b6] hover:text-white"
                  >
                    Set as Current
                  </button>
                )}
                <Link
                  href={`${BASE_PATH}/issue/view/${iss.id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#eceefc] px-3 py-1 font-bold text-[#0f14b6] no-underline"
                >
                  <ExternalLink size={12} />
                  <span>View TOC</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Users & Roles */}
      <div className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 font-display text-base font-bold text-[#0f14b6]">
          <Users size={17} className="text-[#c9a227]" />
          <span>Registered Users & RBAC Roles ({users.length})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-display text-xs">
            <thead>
              <tr className="border-y-2 border-[#0f14b6] text-[#0f14b6] uppercase">
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">Email</th>
                <th className="py-2 px-3">Affiliation</th>
                <th className="py-2 px-3">OJS 3 Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-[#e4e2ec]">
                  <td className="py-2 px-3 font-bold text-[#1d1d2b]">{u.fullName}</td>
                  <td className="py-2 px-3 text-[#5d5f73]">{u.email}</td>
                  <td className="py-2 px-3 text-[#5d5f73]">{u.affiliation || "—"}</td>
                  <td className="py-2 px-3">
                    <select
                      value={u.role}
                      disabled={busy}
                      onChange={(e) => updateUserRole(u.id, e.target.value)}
                      className="rounded-lg border border-[#dcdde6] bg-white px-2 py-1 font-semibold text-[#0f14b6]"
                    >
                      {[
                        "ADMIN",
                        "JOURNAL_MANAGER",
                        "EDITOR_IN_CHIEF",
                        "MANAGING_EDITOR",
                        "SECTION_EDITOR",
                        "REVIEWER",
                        "AUTHOR",
                        "READER",
                      ].map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
