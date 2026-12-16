import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Send, LogIn, UserPlus, CheckCircle2, FileText } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { BASE_PATH, SUBMISSION_CHECKLIST } from "@/lib/ojs-constants";
import { sanitizeEditorialHtml } from "@/lib/security";
import { OjsShell } from "@/components/peuradeun/OjsShell";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Submissions",
};

export default async function AboutSubmissionsPage() {
  const [session, staticPage] = await Promise.all([
    getCurrentSession(),
    prisma.staticPage.findUnique({ where: { slug: "about/submissions" } }),
  ]);

  return (
    <OjsShell>
      <div className="page pkp_op_submissions">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>Submissions</span>
            </li>
          </ol>
        </nav>

        <h1 className="jip-page-banner">Submissions</h1>

        <div className="rounded-2xl border border-[#c9a227] border-l-[6px] bg-gradient-to-r from-[#eceefc] to-[#f7efd2] p-5 mb-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0f14b6] m-0">
                Online Manuscript Submission Portal
              </h2>
              <p className="text-[13.5px] text-[#3c3e52] mt-1 mb-0">
                Submit new manuscripts, upload revised galleys, or track double-blind peer review status in the OJS 3 workflow dashboard.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 flex-none">
              {session ? (
                <Link
                  href={`${BASE_PATH}/submissions`}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0f14b6] px-5 py-2.5 font-display text-xs font-bold text-white no-underline hover:bg-[#c9a227] hover:text-[#221864] transition-colors"
                >
                  <Send size={14} />
                  <span>Make a New Submission</span>
                </Link>
              ) : (
                <>
                  <Link
                    href={`${BASE_PATH}/login?next=${encodeURIComponent(`${BASE_PATH}/submissions`)}`}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0f14b6] px-5 py-2.5 font-display text-xs font-bold text-white no-underline hover:bg-[#c9a227] hover:text-[#221864] transition-colors"
                  >
                    <LogIn size={14} />
                    <span>Login to Submit</span>
                  </Link>
                  <Link
                    href={`${BASE_PATH}/user/register`}
                    className="inline-flex items-center gap-2 rounded-full border border-[#0f14b6] bg-white px-4 py-2.5 font-display text-xs font-bold text-[#0f14b6] no-underline hover:bg-[#eceefc]"
                  >
                    <UserPlus size={14} />
                    <span>Register</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Submission Checklist */}
        <section className="rounded-2xl border border-[#e4e2ec] bg-white p-5 mb-5">
          <h2 className="flex items-center gap-2.5 font-display text-[17px] font-bold text-[#1d1d2b] pb-2.5 mb-3 border-b-2 border-[#c9a227]">
            <CheckCircle2 size={18} className="text-[#0f14b6]" />
            <span>Submission Preparation Checklist</span>
          </h2>
          <p className="text-sm text-[#3c3e52] mb-3">
            As part of the submission process, authors are required to check off their submission&apos;s compliance with all of the following items, and submissions may be returned to authors that do not adhere to these guidelines.
          </p>
          <ol className="space-y-2 m-0 p-0 list-none">
            {SUBMISSION_CHECKLIST.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-3 rounded-xl border border-[#e4e2ec] p-3 text-[13.5px] leading-relaxed text-[#1d1d2b]"
              >
                <span className="flex-none w-6 h-6 rounded-full bg-[#0f14b6] text-white font-display text-xs font-bold grid place-items-center">
                  {i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Copyright Notice */}
        <section className="rounded-2xl border border-[#e4e2ec] bg-white p-5 mb-5">
          <h2 className="flex items-center gap-2.5 font-display text-[17px] font-bold text-[#1d1d2b] pb-2.5 mb-3 border-b-2 border-[#c9a227]">
            <FileText size={18} className="text-[#0f14b6]" />
            <span>Copyright Notice & Author Guidelines</span>
          </h2>
          <p className="text-[13.5px] text-[#3c3e52] leading-relaxed text-justify">
            Authors who publish with Jurnal Ilmiah Peuradeun retain copyright and grant the journal right of first publication with the work simultaneously licensed under a{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0f14b6] font-semibold"
            >
              Creative Commons Attribution-ShareAlike 4.0 International License (CC-BY-SA 4.0)
            </a>
            . Please review the complete{" "}
            <Link href={`${BASE_PATH}/authorguidelines`} className="text-[#0f14b6] font-semibold">
              Author Guidelines
            </Link>{" "}
            and{" "}
            <Link href={`${BASE_PATH}/about/privacy`} className="text-[#0f14b6] font-semibold">
              Privacy Statement
            </Link>{" "}
            before submitting.
          </p>
        </section>

        {staticPage && (
          <details className="rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-4">
            <summary className="cursor-pointer font-display text-xs font-bold uppercase tracking-wider text-[#0f14b6]">
              View Official OJS Submission Policy Details
            </summary>
            <div
              className="mt-3 jip-static-html"
              dangerouslySetInnerHTML={{
                __html: sanitizeEditorialHtml(
                  staticPage.contentHtml.replace(/<\/div>\s*<!--\s*pkp_structure_main\s*-->\s*$/i, "")
                ),
              }}
            />
          </details>
        )}
      </div>
    </OjsShell>
  );
}
