import React from "react";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { HeroJournalProfile } from "@/components/peuradeun/HeroJournalProfile";
import { CurrentIssueSection } from "@/components/peuradeun/CurrentIssueSection";
import { getCurrentIssueWithArticles, getPublishedAnnouncements } from "@/lib/queries";
import { maybeTriggerBackgroundAutoSync } from "@/lib/upstream-sync";
import { BASE_PATH, JOURNAL_META } from "@/lib/ojs-constants";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PeuradeunHomePage() {
  void maybeTriggerBackgroundAutoSync();
  const [currentIssue, announcements] = await Promise.all([
    getCurrentIssueWithArticles(),
    getPublishedAnnouncements(2),
  ]);
  const siteBase = (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://journal.scadindependent.com"
  ).replace(/\/+$/, "");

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
        {announcements.length > 0 && (
          <section className="cmp_announcements mt-6 mb-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 m-0 font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#8a6a0e]">
                <Megaphone size={13} className="text-[#c9a227]" />
                <span>Announcements</span>
              </h2>
              <Link
                href={`${BASE_PATH}/announcement`}
                className="font-display text-xs font-bold text-[#0f14b6] no-underline hover:underline"
              >
                View All &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {announcements.map((ann) => (
                <article
                  key={ann.id}
                  className="rounded-[12px] border border-[#e4e2ec] border-l-4 border-l-[#c9a227] bg-[#f7f7fd] px-4 py-3"
                >
                  <div className="font-display text-[11px] text-[#5d5f73] mb-0.5">
                    {new Date(ann.publishedAt).toISOString().slice(0, 10)}
                  </div>
                  <h3 className="m-0 font-display text-[14.5px] font-bold text-[#0f14b6]">
                    <Link
                      href={`${BASE_PATH}/announcement/view/${ann.id}`}
                      className="text-[#0f14b6] no-underline hover:underline"
                    >
                      {ann.title}
                    </Link>
                  </h3>
                  {ann.summary && (
                    <p className="m-0 mt-1 text-[13px] text-[#3c3e52] line-clamp-2">{ann.summary}</p>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
        <CurrentIssueSection issue={currentIssue} showSectionLabel showViewAll />
      </div>
    </OjsShell>
  );
}
