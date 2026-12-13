import React from "react";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { OjsHeader } from "./OjsHeader";
import { OjsSidebar, type VisitorStatView } from "./OjsSidebar";
import { OjsFooter } from "./OjsFooter";
import { VisitorTracker } from "./VisitorTracker";

const DEFAULT_COUNTRIES = [
  { code: "ID", name: "Indonesia", flag: "🇮🇩", count: 842100 },
  { code: "MY", name: "Malaysia", flag: "🇲🇾", count: 194300 },
  { code: "US", name: "United States", flag: "🇺🇸", count: 98420 },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", count: 44120 },
  { code: "AU", name: "Australia", flag: "🇦🇺", count: 38900 },
  { code: "SG", name: "Singapore", flag: "🇸🇬", count: 29140 },
  { code: "IN", name: "India", flag: "🇮🇳", count: 24800 },
  { code: "SA", name: "Saudi Arabia", flag: "🇸🇦", count: 19620 },
  { code: "NL", name: "Netherlands", flag: "🇳🇱", count: 15430 },
  { code: "DE", name: "Germany", flag: "🇩🇪", count: 12910 },
  { code: "JP", name: "Japan", flag: "🇯🇵", count: 11200 },
  { code: "TR", name: "Turkey", flag: "🇹🇷", count: 9840 },
];

export async function OjsShell({ children }: { children: React.ReactNode }) {
  const [session, latestArticles, statRow] = await Promise.all([
    getCurrentSession(),
    prisma.article.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        title: true,
        publishedAt: true,
        authors: { select: { fullName: true }, orderBy: { order: "asc" } },
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: 5,
    }),
    prisma.visitorStat.findUnique({ where: { id: 1 } }),
  ]);

  let countries = DEFAULT_COUNTRIES;
  if (statRow?.countriesJson) {
    try {
      const parsed = JSON.parse(statRow.countriesJson);
      if (Array.isArray(parsed)) countries = parsed;
    } catch {
      // use default
    }
  }

  const visitorStat: VisitorStatView = {
    totalPageviews: statRow?.totalPageviews ?? 1482910,
    uniqueVisitors: statRow?.uniqueVisitors ?? 412890,
    todayPageviews: statRow?.todayPageviews ?? 1842,
    monthPageviews: statRow?.monthPageviews ?? 46210,
    countries,
  };

  return (
    <div className="pkp_structure_page">
      <VisitorTracker />
      <OjsHeader session={session} />
      <div className="pkp_structure_content has_sidebar">
        <main className="pkp_structure_main" role="main">
          <a id="pkp_content_main" />
          {children}
        </main>
        <OjsSidebar latestArticles={latestArticles} visitorStat={visitorStat} />
      </div>
      <OjsFooter />
    </div>
  );
}
