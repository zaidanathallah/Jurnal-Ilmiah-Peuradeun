import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { BASE_PATH, JOURNAL_META } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { StaticEditorialView } from "@/components/peuradeun/StaticEditorialView";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const SLUG_ALIASES: Record<string, string> = {
  privacy_stat: "about/privacy",
  screport: "plagiarism",
  "about/pub_principles": "ethics",
  reviewer_ethics: "ethics",
  reviewpolicy: "reviewprocess",
  reviewerguide: "reviewer",
};

function normalizeSlug(parts: string[]): string {
  const joined = parts.join("/");
  return SLUG_ALIASES[joined] || joined;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const normalized = normalizeSlug(slug);
  const page = await prisma.staticPage.findUnique({ where: { slug: normalized } });
  return {
    title: page?.title || "Editorial Information",
  };
}

export default async function StaticOjsCatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const normalized = normalizeSlug(slug);

  let page = await prisma.staticPage.findUnique({
    where: { slug: normalized },
  });

  if (!page) {
    // Case-insensitive lookup fallback
    const all = await prisma.staticPage.findMany();
    page =
      all.find((p) => p.slug.toLowerCase() === normalized.toLowerCase()) || null;
  }

  if (!page) {
    notFound();
  }

  const isProfile = normalized.toLowerCase() === "profile" || normalized.toLowerCase() === "about";
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const periodicalJsonLd = isProfile
    ? {
        "@context": "https://schema.org",
        "@type": "Periodical",
        name: JOURNAL_META.title,
        alternateName: `${JOURNAL_META.acronym} — ${JOURNAL_META.subtitle}`,
        url: `${siteBase}${BASE_PATH}/${normalized}`,
        issn: [JOURNAL_META.issnPrint, JOURNAL_META.issnOnline],
        inLanguage: "en",
        license: JOURNAL_META.licenseUrl,
        isAccessibleForFree: true,
        publisher: {
          "@type": "Organization",
          name: JOURNAL_META.publisher,
          url: "https://www.scadindependent.org/",
        },
      }
    : null;

  return (
    <OjsShell>
      {periodicalJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(periodicalJsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <StaticEditorialView title={page.title} contentHtml={page.contentHtml} />
    </OjsShell>
  );
}
