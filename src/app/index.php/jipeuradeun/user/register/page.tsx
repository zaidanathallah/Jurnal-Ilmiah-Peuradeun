"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [country, setCountry] = useState("Indonesia");
  const [orcid, setOrcid] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("AUTHOR");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          username,
          email,
          affiliation,
          country,
          orcid,
          password,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      router.push(`${BASE_PATH}/submissions`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pkp_structure_page min-h-screen flex flex-col">
      <div className="bg-[#000295] border-b-[3px] border-[#c9a227]">
        <Link href={BASE_PATH} className="block">
          <img
            src="/images/peuradeun/header-banner.jpg"
            alt="Jurnal Ilmiah Peuradeun"
            className="w-full h-auto block"
          />
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 bg-[#f7f7fd]">
        <div className="w-full max-w-[540px] rounded-2xl border border-[#e4e2ec] bg-white p-7 shadow-lg">
          <nav className="cmp_breadcrumbs mb-4" aria-label="You are here:">
            <ol>
              <li>
                <Link href={BASE_PATH}>Home</Link>
                <span className="separator">/</span>
              </li>
              <li className="current">
                <span>Register</span>
              </li>
            </ol>
          </nav>

          <h1 className="font-display text-2xl font-bold text-[#0f14b6] m-0 mb-1">
            Register with Jurnal Ilmiah Peuradeun
          </h1>
          <p className="text-xs text-[#5d5f73] font-display mb-5">
            Register to submit manuscripts, receive issue alerts, or volunteer as a peer reviewer.
          </p>

          {error && (
            <div className="mb-4 rounded-xl border border-[#efb7bd] bg-[#fdecee] px-3.5 py-2.5 text-xs font-display font-semibold text-[#b4232f]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5 font-display text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Username *</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Affiliation / Institution</label>
                <input
                  type="text"
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Country</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">ORCID iD (optional)</label>
                <input
                  type="text"
                  value={orcid}
                  onChange={(e) => setOrcid(e.target.value)}
                  placeholder="0000-0000-0000-0000"
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans"
                />
              </div>
              <div>
                <label className="block font-bold text-[#1d1d2b] mb-1">Account Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-[#dcdde6] px-3 py-2 text-sm font-sans bg-white"
                >
                  <option value="AUTHOR">Author (Submit Manuscripts)</option>
                  <option value="REVIEWER">Author &amp; Peer Reviewer</option>
                  <option value="READER">Reader (Notifications)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#0f14b6] py-2.5 px-5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#c9a227] hover:text-[#221864] transition-colors disabled:opacity-60"
            >
              <UserPlus size={14} />
              <span>{loading ? "Creating Account..." : "Register"}</span>
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs font-display">
            <Link href={BASE_PATH} className="text-[#5d5f73] hover:text-[#0f14b6] no-underline">
              &larr; Back to Journal
            </Link>
            <Link href={`${BASE_PATH}/login`} className="font-bold text-[#0f14b6] no-underline hover:underline">
              Already have an account? Login &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
