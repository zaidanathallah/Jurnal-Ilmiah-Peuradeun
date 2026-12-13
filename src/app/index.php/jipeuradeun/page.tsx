import React from "react";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { HeroJournalProfile } from "@/components/peuradeun/HeroJournalProfile";
import { CurrentIssueSection } from "@/components/peuradeun/CurrentIssueSection";
import { getCurrentIssueWithArticles } from "@/lib/queries";
import { BASE_PATH, JOURNAL_META } from "@/lib/ojs-constants";

export const dynamic = "force-dynamic";

export default async function PeuradeunHomePage() {
  const currentIssue = await getCurrentIssueWithArticles();
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

  const periodicalJsonLd = {
    "@context": "https://schema.org",
    "@type": "Periodical",
    name: JOURNAL_META.title,
    alternateName: `${JOURNAL_META.acronym} — ${JOURNAL_META.subtitle}`,
    url: `${siteBase}${BASE_PATH}`,
    issn: [JOURNAL_META.issnPrint, JOURNAL_META.issnOnline],
    inLanguage: "en",
    license: JOURNAL_META.licenseUrl,
    isAccessibleForFree: true,
    publisher: {
      "@type": "Organization",
      name: JOURNAL_META.publisher,
      url: "https://www.scadindependent.org/",
    },
    ...(currentIssue
      ? {
          hasPart: {
            "@type": "PublicationIssue",
            issueNumber: String(currentIssue.number),
            name: currentIssue.title,
            datePublished: currentIssue.publishedAt
              ? new Date(currentIssue.publishedAt).toISOString().slice(0, 10)
              : undefined,
            url: `${siteBase}${BASE_PATH}/issue/view/${currentIssue.id}`,
            isPartOf: {
              "@type": "PublicationVolume",
              volumeNumber: String(currentIssue.volume),
            },
          },
        }
      : {}),
  };

  return (
    <OjsShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(periodicalJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="page_index_journal">
        <HeroJournalProfile />
        <CurrentIssueSection issue={currentIssue} showSectionLabel showViewAll />
      </div>
    </OjsShell>
  );
}
