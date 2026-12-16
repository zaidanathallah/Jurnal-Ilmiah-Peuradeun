"use client";

import React, { useState } from "react";
import Link from "next/link";
import { UserPlus, CheckCircle2 } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";

export function ReviewerApplicationForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [country, setCountry] = useState("Indonesia");
  const [orcid, setOrcid] = useState("");
  const [expertise, setExpertise] = useState("");
  const [bio, setBio] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/reviewer-applications", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, affiliation, country, orcid, expertise, bio }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit application");
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit application");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-[#bfe3cf] bg-[#e7f6ee] p-6 text-[#17784a]">
        <div className="flex items-center gap-2 font-display text-base font-bold">
          <CheckCircle2 size={20} />
          <span>Reviewer Application Submitted</span>
        </div>
        <p className="mt-2 text-sm">
          Thank you, <strong>{fullName}</strong>. Our Editorial Board will review your expertise and credentials for Jurnal Ilmiah Peuradeun peer-review invitations.
        </p>
        <Link
          href={BASE_PATH}
          className="inline-block mt-3 font-display text-xs font-bold text-[#0f14b6] hover:underline"
        >
          &larr; Return to Journal Homepage
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-[#e4e2ec] bg-white p-5 space-y-4 shadow-sm">
      <div className="flex items-center gap-2 font-display text-base font-bold text-[#0f14b6] border-b border-[#e4e2ec] pb-2.5">
        <UserPlus size={18} className="text-[#c9a227]" />
        <span>Apply to Become a Peer Reviewer</span>
      </div>

      {error && (
        <div className="rounded-lg bg-[#fdecee] border border-[#efb7bd] px-3 py-2 text-xs text-[#b4232f] font-display font-semibold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 font-display text-xs">
        <div>
          <label className="block font-bold text-[#1d1d2b] mb-1">Full Name & Title *</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g., Dr. Ahmad Fauzi, M.Si."
            className="w-full rounded-lg border border-[#dcdde6] px-3 py-2 text-sm font-sans"
          />
        </div>
        <div>
          <label className="block font-bold text-[#1d1d2b] mb-1">Institutional Email *</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@university.edu"
            className="w-full rounded-lg border border-[#dcdde6] px-3 py-2 text-sm font-sans"
          />
        </div>
        <div>
          <label className="block font-bold text-[#1d1d2b] mb-1">Affiliation / Institution *</label>
          <input
            type="text"
            required
            value={affiliation}
            onChange={(e) => setAffiliation(e.target.value)}
            placeholder="University, Faculty, City"
            className="w-full rounded-lg border border-[#dcdde6] px-3 py-2 text-sm font-sans"
          />
        </div>
        <div>
          <label className="block font-bold text-[#1d1d2b] mb-1">Country *</label>
          <input
            type="text"
            required
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full rounded-lg border border-[#dcdde6] px-3 py-2 text-sm font-sans"
          />
        </div>
        <div>
          <label className="block font-bold text-[#1d1d2b] mb-1">ORCID iD</label>
          <input
            type="text"
            value={orcid}
            onChange={(e) => setOrcid(e.target.value)}
            placeholder="0000-0000-0000-0000"
            className="w-full rounded-lg border border-[#dcdde6] px-3 py-2 text-sm font-sans"
          />
        </div>
        <div>
          <label className="block font-bold text-[#1d1d2b] mb-1">Areas of Expertise *</label>
          <input
            type="text"
            required
            value={expertise}
            onChange={(e) => setExpertise(e.target.value)}
            placeholder="e.g., Islamic Economics, Education Policy, Constitutional Law"
            className="w-full rounded-lg border border-[#dcdde6] px-3 py-2 text-sm font-sans"
          />
        </div>
      </div>

      <div className="font-display text-xs">
        <label className="block font-bold text-[#1d1d2b] mb-1">Academic Bio & Publication Track Record</label>
        <textarea
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Brief summary of recent Scopus/WoS publications or reviewing experience..."
          className="w-full rounded-lg border border-[#dcdde6] px-3 py-2 text-sm font-sans"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center gap-2 rounded-full bg-[#0f14b6] px-6 py-2.5 font-display text-xs font-bold text-white hover:bg-[#c9a227] hover:text-[#221864] transition-colors disabled:opacity-50"
      >
        <UserPlus size={14} />
        <span>{submitting ? "Submitting..." : "Submit Reviewer Application"}</span>
      </button>
    </form>
  );
}
