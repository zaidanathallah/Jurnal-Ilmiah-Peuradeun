import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { parseKeywords } from "@/lib/queries";
import { BASE_PATH, JOURNAL_META } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { ArticleDetailClient } from "@/components/peuradeun/ArticleDetailClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function findArticleByIdOrSource(rawId: string) {
  const num = Number(rawId);
  if (!Number.isInteger(num) || num <= 0) return null;
  return prisma.article.findFirst({
    where: { OR: [{ id: num }, { sourceId: num }, { upstreamId: rawId }] },
    include: {
      authors: { orderBy: { order: "asc" } },
      issue: true,
      galleys: true,
      references: { orderBy: { order: "asc" } },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ articleId: string }>;
}): Promise<Metadata> {
  const { articleId } = await params;
  const article = await findArticleByIdOrSource(articleId);

  if (!article) return { title: "Article Not Found" };

  const siteBase = (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://journal.scadindependent.com"
  ).replace(/\/+$/, "");
  const articleUrl = `${siteBase}${BASE_PATH}/article/view/${article.id}`;
  const pdfGalley = article.galleys.find((g) => g.type === "PDF");
  const pdfUrl = pdfGalley
    ? `${siteBase}${BASE_PATH}/article/download/${article.id}/${pdfGalley.id}`
    : "";
  const keywords = parseKeywords(article.keywords);
  const [firstPage, lastPage] = (article.pages || "").split("-");
  const isoPubDate = article.publishedAt
    ? new Date(article.publishedAt).toISOString().slice(0, 10)
    : "";
  const slashPubDate = isoPubDate.replace(/-/g, "/");
  const fullTitle = article.subtitle ? `${article.title}: ${article.subtitle}` : article.title;

  const other: Record<string, string | string[]> = {
    gs_meta_revision: "1.1",
    citation_journal_title: JOURNAL_META.title,
    citation_journal_abbrev: JOURNAL_META.acronym,
    citation_issn: [JOURNAL_META.issnPrint, JOURNAL_META.issnOnline],
    citation_publisher: JOURNAL_META.publisher,
    citation_title: fullTitle,
    citation_language: "en",
    citation_abstract_html_url: articleUrl,
    citation_abstract: article.abstract,
    "DC.Title": fullTitle,
    "DC.Description": article.abstract,
    "DC.Publisher": JOURNAL_META.publisher,
    "DC.Source": JOURNAL_META.title,
    "DC.Source.ISSN": JOURNAL_META.issnOnline,
    "DC.Type": "Text.Serial.Journal",
    "DC.Identifier.URI": articleUrl,
    "DC.Rights": "CC BY-SA 4.0",
  };

  if (slashPubDate) {
    other.citation_publication_date = slashPubDate;
    other.citation_online_date = slashPubDate;
    other.citation_date = slashPubDate;
    other["DC.Date"] = isoPubDate;
    other["DC.Date.issued"] = isoPubDate;
  }
  if (article.issue) {
    other.citation_volume = String(article.issue.volume);
    other.citation_issue = String(article.issue.number);
  }
  if (firstPage) other.citation_firstpage = firstPage.trim();
  if (lastPage) other.citation_lastpage = lastPage.trim();
  if (article.doi) {
    other.citation_doi = article.doi;
    other["DC.Identifier.DOI"] = article.doi;
  }
  if (pdfUrl) {
    other.citation_pdf_url = pdfUrl;
  }
  if (article.authors.length > 0) {
    other.citation_author = article.authors.map((a) => a.fullName);
    other["DC.Creator"] = article.authors.map((a) => a.fullName);
    other["DC.Creator.PersonalName"] = article.authors.map((a) => a.fullName);
    const institutions = article.authors.map((a) => a.affiliation || "").filter(Boolean);
    if (institutions.length > 0) {
      other.citation_author_institution = institutions;
    }
    const orcids = article.authors
      .map((a) => a.orcid || "")
      .filter(Boolean)
      .map((o) => (o.startsWith("http") ? o : `https://orcid.org/${o}`));
    if (orcids.length > 0) {
      other.citation_author_orcid = orcids;
    }
  }
  if (keywords.length > 0) {
    other.citation_keywords = keywords;
    other["DC.Subject"] = keywords;
  }
  if (article.references.length > 0) {
    other.citation_reference = article.references.map((r) => r.rawText);
  }

  return {
    title: article.title,
    description: article.abstract.slice(0, 160),
    other,
  };
}

export default async function ArticleViewPage({
  params,
}: {
  params: Promise<{ articleId: string }>;
}) {
  const { articleId } = await params;
  const article = await findArticleByIdOrSource(articleId);

  if (!article) notFound();

  if (article.status !== "PUBLISHED") {
    const session = await getCurrentSession();
    const allowed =
      session && (isEditorialRole(session.role) || article.submitterId === session.userId);
    if (!allowed) notFound();
  }

  const keywords = parseKeywords(article.keywords);
  const pdfGalley = article.galleys.find((g) => g.type === "PDF");
  const siteBase = (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://journal.scadindependent.com"
  ).replace(/\/+$/, "");
  const [pageStart, pageEnd] = (article.pages || "").split("-").map((s) => s.trim());

  const scholarlyJsonLd = {
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    headline: article.subtitle ? `${article.title}: ${article.subtitle}` : article.title,
    name: article.title,
    description: article.abstract.slice(0, 300),
    abstract: article.abstract,
    keywords,
    inLanguage: "en",
    isAccessibleForFree: true,
    license: JOURNAL_META.licenseUrl,
    datePublished: article.publishedAt
      ? new Date(article.publishedAt).toISOString().slice(0, 10)
      : undefined,
    url: `${siteBase}${BASE_PATH}/article/view/${article.id}`,
    ...(article.doi
      ? {
          identifier: `https://doi.org/${article.doi}`,
          sameAs: `https://doi.org/${article.doi}`,
        }
      : {}),
    ...(pageStart ? { pageStart } : {}),
    ...(pageEnd ? { pageEnd } : {}),
    author: article.authors.map((a) => ({
      "@type": "Person",
      name: a.fullName,
      ...(a.affiliation
        ? {
            affiliation: {
              "@type": "Organization",
              name: a.affiliation,
            },
          }
        : {}),
      ...(a.orcid
        ? {
            sameAs: a.orcid.startsWith("http") ? a.orcid : `https://orcid.org/${a.orcid}`,
          }
        : {}),
    })),
    ...(article.issue
      ? {
          isPartOf: {
            "@type": "PublicationIssue",
            issueNumber: String(article.issue.number),
            datePublished: article.issue.publishedAt
              ? new Date(article.issue.publishedAt).toISOString().slice(0, 10)
              : undefined,
            isPartOf: {
              "@type": "PublicationVolume",
              volumeNumber: String(article.issue.volume),
              isPartOf: {
                "@type": "Periodical",
                name: JOURNAL_META.title,
                issn: [JOURNAL_META.issnPrint, JOURNAL_META.issnOnline],
              },
            },
          },
        }
      : {}),
    publisher: {
      "@type": "Organization",
      name: JOURNAL_META.publisher,
    },
    ...(pdfGalley
      ? {
          encoding: {
            "@type": "MediaObject",
            encodingFormat: "application/pdf",
            contentUrl: `${siteBase}${BASE_PATH}/article/download/${article.id}/${pdfGalley.id}`,
          },
        }
      : {}),
    ...(article.references.length > 0
      ? {
          citation: article.references.map((r) => r.rawText),
        }
      : {}),
  };

  const data = {
    id: article.id,
    title: article.title,
    subtitle: article.subtitle,
    abstract: article.abstract,
    keywords,
    doi: article.doi,
    pages: article.pages,
    section: article.section,
    receivedAt: article.receivedAt ? article.receivedAt.toISOString() : null,
    acceptedAt: article.acceptedAt ? article.acceptedAt.toISOString() : null,
    publishedAt: article.publishedAt ? article.publishedAt.toISOString() : null,
    abstractViews: article.abstractViews,
    pdfDownloads: article.pdfDownloads,
    issue: article.issue
      ? {
          id: article.issue.id,
          volume: article.issue.volume,
          number: article.issue.number,
          year: article.issue.year,
          title: article.issue.title,
          coverImage: article.issue.coverImage,
        }
      : null,
    authors: article.authors.map((a) => ({
      id: a.id,
      order: a.order,
      fullName: a.fullName,
      email: a.email,
      affiliation: a.affiliation,
      country: a.country,
      orcid: a.orcid,
      isCorresponding: a.isCorresponding,
    })),
    references: article.references.map((r) => ({
      id: r.id,
      order: r.order,
      rawText: r.rawText,
      doiUrl: r.doiUrl,
    })),
    galleys: article.galleys.map((g) => ({
      id: g.id,
      label: g.label,
      type: g.type,
      fileName: g.fileName,
      pageCount: g.pageCount,
      downloads: g.downloads,
    })),
  };

  return (
    <OjsShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(scholarlyJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <ArticleDetailClient article={data} />
    </OjsShell>
  );
}
