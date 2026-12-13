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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ articleId: string }>;
}): Promise<Metadata> {
  const { articleId } = await params;
  const id = Number(articleId);
  if (Number.isNaN(id)) return { title: "Article Not Found" };

  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      authors: { orderBy: { order: "asc" } },
      issue: true,
      galleys: true,
      references: { orderBy: { order: "asc" } },
    },
  });

  if (!article) return { title: "Article Not Found" };

  const siteBase = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const articleUrl = `${siteBase}${BASE_PATH}/article/view/${article.id}`;
  const pdfGalley = article.galleys.find((g) => g.type === "PDF");
  const pdfUrl = pdfGalley
    ? `${siteBase}${BASE_PATH}/article/download/${article.id}/${pdfGalley.id}`
    : "";
  const keywords = parseKeywords(article.keywords);
  const [firstPage, lastPage] = (article.pages || "").split("-");
  const pubDate = article.publishedAt
    ? new Date(article.publishedAt).toISOString().slice(0, 10).replace(/-/g, "/")
    : "";

  const other: Record<string, string | string[]> = {
    gs_meta_revision: "1.1",
    citation_journal_title: JOURNAL_META.title,
    citation_journal_abbrev: "jip",
    citation_issn: JOURNAL_META.issnOnline,
    citation_title: article.subtitle ? `${article.title}: ${article.subtitle}` : article.title,
    citation_language: "en",
    citation_abstract_html_url: articleUrl,
    citation_abstract: article.abstract,
    "DC.Title": article.title,
    "DC.Description": article.abstract,
    "DC.Source": JOURNAL_META.title,
    "DC.Source.ISSN": JOURNAL_META.issnOnline,
    "DC.Identifier.URI": articleUrl,
    "DC.Rights": JOURNAL_META.licenseUrl,
  };

  if (pubDate) {
    other.citation_date = pubDate;
    other["DC.Date.issued"] = new Date(article.publishedAt!).toISOString().slice(0, 10);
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
    other["DC.Creator.PersonalName"] = article.authors.map((a) => a.fullName);
    const institutions = article.authors.map((a) => a.affiliation || "").filter(Boolean);
    if (institutions.length > 0) {
      other.citation_author_institution = institutions;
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
  const id = Number(articleId);
  if (Number.isNaN(id)) notFound();

  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      issue: true,
      authors: { orderBy: { order: "asc" } },
      references: { orderBy: { order: "asc" } },
      galleys: true,
    },
  });

  if (!article) notFound();

  if (article.status !== "PUBLISHED") {
    const session = await getCurrentSession();
    const allowed =
      session && (isEditorialRole(session.role) || article.submitterId === session.userId);
    if (!allowed) notFound();
  }

  const data = {
    id: article.id,
    title: article.title,
    subtitle: article.subtitle,
    abstract: article.abstract,
    keywords: parseKeywords(article.keywords),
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
      <ArticleDetailClient article={data} />
    </OjsShell>
  );
}
