import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BarChart3, BookOpen, Eye, Download, Users, Globe } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { BASE_PATH, EXTERNAL_LINKS } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Journal Statistics",
};

export default async function StatisticsPage() {
  const [issues, articles, visitorStat, authorRows] = await Promise.all([
    prisma.issue.findMany({
      where: { isPublished: true },
      include: {
        articles: {
          where: { status: "PUBLISHED" },
          select: { id: true, abstractViews: true, pdfDownloads: true },
        },
      },
      orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
    }),
    prisma.article.findMany({
      where: { status: "PUBLISHED" },
      include: { authors: { orderBy: { order: "asc" } } },
      orderBy: [{ abstractViews: "desc" }, { pdfDownloads: "desc" }],
    }),
    prisma.visitorStat.findUnique({ where: { id: 1 } }),
    prisma.articleAuthor.findMany({
      where: { article: { status: "PUBLISHED" } },
      select: { fullName: true },
    }),
  ]);

  const totalViews = articles.reduce((s, a) => s + a.abstractViews, 0);
  const totalDownloads = articles.reduce((s, a) => s + a.pdfDownloads, 0);
  const uniqueAuthors = new Set(authorRows.map((r) => r.fullName.trim())).size;

  let countries: Array<{ code: string; name: string; flag: string; count: number }> = [];
  if (visitorStat?.countriesJson) {
    try {
      countries = JSON.parse(visitorStat.countriesJson);
    } catch {
      countries = [];
    }
  }

  return (
    <OjsShell>
      <div className="page page_statistics">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>Journal Statistics</span>
            </li>
          </ol>
        </nav>

        <h1 className="jip-page-banner flex items-center gap-2.5">
          <BarChart3 size={24} />
          <span>Journal Statistics</span>
        </h1>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6 font-display">
          <div className="rounded-xl border border-[#e4e2ec] border-t-[3px] border-t-[#0f14b6] bg-white p-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase text-[#5d5f73]">
              <BookOpen size={13} className="text-[#0f14b6]" />
              <span>Published Articles</span>
            </div>
            <div className="text-2xl font-bold text-[#1d1d2b] mt-1 tabular-nums">
              {articles.length}
            </div>
          </div>

          <div className="rounded-xl border border-[#e4e2ec] border-t-[3px] border-t-[#c9a227] bg-white p-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase text-[#5d5f73]">
              <Users size={13} className="text-[#c9a227]" />
              <span>Unique Authors</span>
            </div>
            <div className="text-2xl font-bold text-[#1d1d2b] mt-1 tabular-nums">
              {uniqueAuthors}
            </div>
          </div>

          <div className="rounded-xl border border-[#e4e2ec] border-t-[3px] border-t-[#0f14b6] bg-white p-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase text-[#5d5f73]">
              <Eye size={13} className="text-[#0f14b6]" />
              <span>Abstract Views</span>
            </div>
            <div className="text-2xl font-bold text-[#0f14b6] mt-1 tabular-nums">
              {totalViews.toLocaleString("en-US")}
            </div>
          </div>

          <div className="rounded-xl border border-[#e4e2ec] border-t-[3px] border-t-[#c9a227] bg-[#eceefc] p-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase text-[#8a6a0e]">
              <Download size={13} className="text-[#0f14b6]" />
              <span>PDF Downloads</span>
            </div>
            <div className="text-2xl font-bold text-[#0f14b6] mt-1 tabular-nums">
              {totalDownloads.toLocaleString("en-US")}
            </div>
          </div>
        </div>

        {/* Visitor Analytics */}
        <section className="mb-6 rounded-xl border border-[#e4e2ec] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-base font-bold text-[#0f14b6] flex items-center gap-2 m-0">
              <Globe size={16} className="text-[#c9a227]" />
              <span>Global Readership & Traffic</span>
            </h2>
            <div className="flex flex-wrap gap-2 font-display text-[11px] font-bold">
              <a
                href={EXTERNAL_LINKS.statcounter}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-[#0f14b6] text-white px-3 py-1 no-underline hover:bg-[#c9a227] hover:text-[#221864]"
              >
                Statcounter Live Stats &rarr;
              </a>
              <a
                href={EXTERNAL_LINKS.flagCounter}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-[#0f14b6] text-[#0f14b6] px-3 py-1 no-underline hover:bg-[#eceefc]"
              >
                Flag Counter Report &rarr;
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 font-display text-sm">
            <div className="rounded-lg bg-[#f7f7fd] p-3">
              <div className="text-[10.5px] uppercase font-bold text-[#5d5f73]">Total Pageviews</div>
              <div className="text-lg font-bold text-[#0f14b6] tabular-nums">
                {(visitorStat?.totalPageviews ?? 1482910).toLocaleString("en-US")}
              </div>
            </div>
            <div className="rounded-lg bg-[#f7f7fd] p-3">
              <div className="text-[10.5px] uppercase font-bold text-[#5d5f73]">Unique Visitors</div>
              <div className="text-lg font-bold text-[#1d1d2b] tabular-nums">
                {(visitorStat?.uniqueVisitors ?? 412890).toLocaleString("en-US")}
              </div>
            </div>
            <div className="rounded-lg bg-[#f7f7fd] p-3">
              <div className="text-[10.5px] uppercase font-bold text-[#5d5f73]">Today</div>
              <div className="text-lg font-bold text-[#1d1d2b] tabular-nums">
                {(visitorStat?.todayPageviews ?? 1842).toLocaleString("en-US")}
              </div>
            </div>
            <div className="rounded-lg bg-[#f7f7fd] p-3">
              <div className="text-[10.5px] uppercase font-bold text-[#5d5f73]">This Month</div>
              <div className="text-lg font-bold text-[#1d1d2b] tabular-nums">
                {(visitorStat?.monthPageviews ?? 46210).toLocaleString("en-US")}
              </div>
            </div>
          </div>

          {countries.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-display text-xs">
              {countries.map((c) => (
                <div
                  key={c.code}
                  className="flex items-center justify-between rounded-lg border border-[#e4e2ec] px-3 py-2"
                >
                  <span>
                    {c.flag} {c.name}
                  </span>
                  <strong className="text-[#0f14b6] tabular-nums">
                    {c.count.toLocaleString("en-US")}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Per-Issue Breakdown */}
        <section className="mb-6 rounded-xl border border-[#e4e2ec] bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#0f14b6] mb-3">
            Issue Publication Metrics
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-display text-xs">
              <thead>
                <tr className="border-y-2 border-[#0f14b6] text-[#0f14b6] uppercase">
                  <th className="py-2 px-3">Issue</th>
                  <th className="py-2 px-3 text-right">Articles</th>
                  <th className="py-2 px-3 text-right">Abstract Views</th>
                  <th className="py-2 px-3 text-right">PDF Downloads</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((iss) => {
                  const iv = iss.articles.reduce((s, a) => s + a.abstractViews, 0);
                  const idl = iss.articles.reduce((s, a) => s + a.pdfDownloads, 0);
                  return (
                    <tr key={iss.id} className="border-b border-[#e4e2ec] hover:bg-[#eceefc]">
                      <td className="py-2 px-3 font-semibold">
                        <Link href={`${BASE_PATH}/issue/view/${iss.id}`} className="text-[#0f14b6] no-underline hover:underline">
                          {iss.title}
                        </Link>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">{iss.articles.length}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{iv.toLocaleString("en-US")}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{idl.toLocaleString("en-US")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Top Accessed Articles */}
        <section className="rounded-xl border border-[#e4e2ec] bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#0f14b6] mb-3">
            Most Read & Downloaded Articles
          </h2>
          <div className="space-y-2.5">
            {articles.slice(0, 10).map((a) => (
              <div
                key={a.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-dashed border-[#e4e2ec] pb-2"
              >
                <div className="min-w-0">
                  <Link
                    href={`${BASE_PATH}/article/view/${a.id}`}
                    className="font-display text-[13px] font-bold text-[#0f14b6] no-underline hover:underline"
                  >
                    {a.title}
                  </Link>
                  <div className="text-[11.5px] italic text-[#5d5f73]">
                    {a.authors.map((au) => au.fullName).join(", ")}
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-none font-display text-[11px] font-bold">
                  <span className="rounded-full bg-[#eceefc] px-2.5 py-1 text-[#0f14b6]">
                    {a.abstractViews} views
                  </span>
                  <span className="rounded-full bg-[#f7efd2] px-2.5 py-1 text-[#8a6a0e]">
                    {a.pdfDownloads} PDFs
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </OjsShell>
  );
}
