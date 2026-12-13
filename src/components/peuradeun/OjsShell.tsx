import React from "react";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { OjsHeader } from "./OjsHeader";
import { OjsSidebar, type VisitorStatView } from "./OjsSidebar";
import { OjsFooter } from "./OjsFooter";
import { VisitorTracker } from "./VisitorTracker";

const DEFAULT_COUNTRIES = [
  { code: "ID", name: "Indonesia", flag: "🇮🇩", count: 7142 },
  { code: "US", name: "United States", flag: "🇺🇸", count: 1155 },
  { code: "MY", name: "Malaysia", flag: "🇲🇾", count: 400 },
  { code: "IN", name: "India", flag: "🇮🇳", count: 354 },
  { code: "PH", name: "Philippines", flag: "🇵🇭", count: 346 },
  { code: "FR", name: "France", flag: "🇫🇷", count: 123 },
  { code: "CN", name: "China", flag: "🇨🇳", count: 112 },
  { code: "SG", name: "Singapore", flag: "🇸🇬", count: 104 },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", count: 99 },
  { code: "DE", name: "Germany", flag: "🇩🇪", count: 95 },
  { code: "JP", name: "Japan", flag: "🇯🇵", count: 69 },
  { code: "TR", name: "Turkey", flag: "🇹🇷", count: 60 },
  { code: "NL", name: "Netherlands", flag: "🇳🇱", count: 51 },
  { code: "PL", name: "Poland", flag: "🇵🇱", count: 50 },
  { code: "TH", name: "Thailand", flag: "🇹🇭", count: 46 },
];

export async function OjsShell({ children }: { children: React.ReactNode }) {
  const [session, statRow] = await Promise.all([
    getCurrentSession(),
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
    totalPageviews: statRow?.totalPageviews ?? 761583,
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
        <OjsSidebar visitorStat={visitorStat} />
      </div>
      <OjsFooter />
    </div>
  );
}
