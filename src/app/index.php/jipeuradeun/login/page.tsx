"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LogIn, ShieldCheck, UserCheck } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || `${BASE_PATH}/submissions`;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      router.push(nextUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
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
        <div className="w-full max-w-[460px] rounded-2xl border border-[#e4e2ec] bg-white p-7 shadow-lg">
          <nav className="cmp_breadcrumbs mb-4" aria-label="You are here:">
            <ol>
              <li>
                <Link href={BASE_PATH}>Home</Link>
                <span className="separator">/</span>
              </li>
              <li className="current">
                <span>Login</span>
              </li>
            </ol>
          </nav>

          <h1 className="font-display text-2xl font-bold text-[#0f14b6] m-0 mb-1">
            Login to OJS Portal
          </h1>
          <p className="text-xs text-[#5d5f73] font-display mb-5">
            Access editorial workflow, peer review, or manuscript submission.
          </p>

          {error && (
            <div className="mb-4 rounded-xl border border-[#efb7bd] bg-[#fdecee] px-3.5 py-2.5 text-xs font-display font-semibold text-[#b4232f]">
              {error}
            </div>
          )}

          <form onSubmit={submitCredentials} className="space-y-4 font-display">
            <div>
              <label className="block text-xs font-bold text-[#1d1d2b] mb-1">
                Email or Username
              </label>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="editor@peuradeun-demo.local"
                className="w-full rounded-xl border border-[#dcdde6] px-3.5 py-2.5 text-sm font-sans focus:border-[#0f14b6] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1d1d2b] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#dcdde6] px-3.5 py-2.5 text-sm font-sans focus:border-[#0f14b6] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#0f14b6] py-2.5 px-5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#c9a227] hover:text-[#221864] transition-colors disabled:opacity-60"
            >
              <LogIn size={14} />
              <span>{loading ? "Signing in..." : "Login"}</span>
            </button>
          </form>

          {/* Demo Role Switcher */}
          <div className="mt-6 rounded-xl border border-[#c9cef7] bg-[#eceefc] p-3.5">
            <div className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-[#0f14b6] mb-2">
              <ShieldCheck size={14} className="text-[#8a6a0e]" />
              <span>Demo Accounts (Local Development)</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-[11.5px] font-display">
              <button
                type="button"
                onClick={() => fillDemo("editor@peuradeun-demo.local", "DemoEditor123!")}
                className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 text-left border border-[#dcdff3] hover:border-[#0f14b6]"
              >
                <span>
                  <strong className="text-[#0f14b6]">Editor-in-Chief</strong> · editor@peuradeun-demo.local
                </span>
                <UserCheck size={13} className="text-[#0f14b6]" />
              </button>
              <button
                type="button"
                onClick={() => fillDemo("admin@peuradeun-demo.local", "DemoAdmin123!")}
                className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 text-left border border-[#dcdff3] hover:border-[#0f14b6]"
              >
                <span>
                  <strong className="text-[#0f14b6]">Journal Manager</strong> · admin@peuradeun-demo.local
                </span>
                <UserCheck size={13} className="text-[#0f14b6]" />
              </button>
              <button
                type="button"
                onClick={() => fillDemo("reviewer@peuradeun-demo.local", "DemoReviewer123!")}
                className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 text-left border border-[#dcdff3] hover:border-[#0f14b6]"
              >
                <span>
                  <strong className="text-[#0f14b6]">Peer Reviewer</strong> · reviewer@peuradeun-demo.local
                </span>
                <UserCheck size={13} className="text-[#0f14b6]" />
              </button>
              <button
                type="button"
                onClick={() => fillDemo("author@peuradeun-demo.local", "DemoAuthor123!")}
                className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 text-left border border-[#dcdff3] hover:border-[#0f14b6]"
              >
                <span>
                  <strong className="text-[#0f14b6]">Author</strong> · author@peuradeun-demo.local
                </span>
                <UserCheck size={13} className="text-[#0f14b6]" />
              </button>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between text-xs font-display">
            <Link href={BASE_PATH} className="text-[#5d5f73] hover:text-[#0f14b6] no-underline">
              &larr; Back to Journal
            </Link>
            <Link href={`${BASE_PATH}/user/register`} className="font-bold text-[#0f14b6] no-underline hover:underline">
              Create Author Account &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center font-display text-sm">Loading login...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
