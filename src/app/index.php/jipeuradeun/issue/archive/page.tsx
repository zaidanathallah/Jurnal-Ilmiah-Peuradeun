import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BookOpen, ChevronRight } from "lucide-react";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { prisma } from "@/lib/prisma";
import { BASE_PATH } from "@/lib/ojs-constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Archives",
};

export default async function ArchivesPage() {
  const issues = await prisma.issue.findMany({
    where: { isPublished: true },
    include: {
      _count: { select: { articles: { where: { status: "PUBLISHED" } } } },
    },
    orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
  });

  return (
    <OjsShell>
      <div className="page pkp_op_archive">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>Archives</span>
            </li>
          </ol>
        </nav>

        <h1 className="jip-page-banner">Archives</h1>

        {issues.length === 0 ? (
          <p className="text-sm text-[#5d5f73]">No published issues available yet.</p>
        ) : (
          <ul className="issues_archive">
            {issues.map((issue, idx) => {
              const isLatest = idx === 0;
              const shortLabel = `Vol. ${issue.volume} No. ${issue.number} (${issue.year})`;
              const pubStr = issue.publishedAt
                ? new Date(issue.publishedAt).toISOString().slice(0, 10)
                : "";

              return (
                <li key={issue.id} className={isLatest ? "col-span-full" : ""}>
                  <Link
                    href={`${BASE_PATH}/issue/view/${issue.id}`}
                    className={`group relative flex items-center gap-3.5 rounded-[14px] p-3.5 pr-10 no-underline transition-all ${
                      isLatest
                        ? "bg-[radial-gradient(120%_140%_at_100%_0%,#1f26c4_0%,#0a0e86_55%,#07053d_100%)] shadow-[inset_0_0_0_2px_#c9a227,0_16px_30px_-20px_rgba(10,14,134,0.9)] hover:-translate-y-0.5"
                        : "bg-white border border-[#e4e2ec] shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)] hover:-translate-y-0.5 hover:border-[#d8d5ea] hover:shadow-[0_14px_28px_-18px_rgba(21,15,69,0.45),inset_4px_0_0_#c9a227]"
                    }`}
                  >
                    {isLatest ? (
                      <div className="relative flex-none w-[52px] h-[52px] rounded-xl bg-[#c9a227] grid place-items-center shadow-[0_0_0_3px_rgba(201,162,39,0.28)]">
                        <img
                          src={issue.coverImage || "/images/peuradeun/journal-cover.jpg"}
                          alt={shortLabel}
                          className="w-7 h-[41px] object-cover rounded-[2px] shadow-md transition-transform group-hover:scale-110"
                        />
                      </div>
                    ) : (
                      <div className="flex-none w-11 h-11 rounded-xl bg-[#eceefc] text-[#0f14b6] grid place-items-center transition-colors group-hover:bg-[#0f14b6] group-hover:text-[#f5c518]">
                        <BookOpen size={19} />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div
                        className={`font-display text-[11px] font-semibold tracking-[0.08em] uppercase ${
                          isLatest ? "text-[#f1d27a]" : "text-[#5d5f73]"
                        }`}
                      >
                        {isLatest && <span className="text-white">Latest issue · </span>}
                        Jurnal Ilmiah Peuradeun
                        {pubStr ? ` · ${pubStr}` : ""}
                      </div>
                      <div
                        className={`font-display font-bold leading-snug ${
                          isLatest ? "text-[20px] text-white" : "text-[17px] text-[#0f14b6]"
                        }`}
                      >
                        {shortLabel}
                      </div>
                      <div
                        className={`font-display text-[11px] mt-0.5 ${
                          isLatest ? "text-[#dfe2ff]" : "text-[#5d5f73]"
                        }`}
                      >
                        {issue._count.articles} published{" "}
                        {issue._count.articles === 1 ? "article" : "articles"}
                      </div>
                    </div>

                    <ChevronRight
                      size={20}
                      className={`absolute right-4 top-1/2 -translate-y-1/2 transition-transform group-hover:translate-x-1 ${
                        isLatest ? "text-[#f1d27a]" : "text-[#c9cef7] group-hover:text-[#c9a227]"
                      }`}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </OjsShell>
  );
}
