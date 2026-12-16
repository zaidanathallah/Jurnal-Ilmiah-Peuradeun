"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FileText,
  FileDown,
  KeyRound,
  Tag,
  Calendar,
  BookOpen,
  FolderOpen,
  Scale,
  Quote,
  Download,
  Copy,
  Check,
  BarChart3,
  Mail,
  User,
} from "lucide-react";
import { BASE_PATH, EXTERNAL_LINKS } from "@/lib/ojs-constants";
import { trackGaEvent } from "@/lib/analytics";
import {
  formatCitation,
  generateBibtex,
  generateRis,
  type CitationFormat,
} from "@/lib/citations";

export interface ArticleDetailViewData {
  id: number;
  title: string;
  subtitle?: string | null;
  abstract: string;
  keywords: string[];
  doi?: string | null;
  pages?: string | null;
  section: string;
  receivedAt?: string | null;
  acceptedAt?: string | null;
  publishedAt?: string | null;
  abstractViews: number;
  pdfDownloads: number;
  issue: {
    id: number;
    volume: number;
    number: number;
    year: number;
    title: string;
    coverImage: string;
  } | null;
  authors: Array<{
    id: number;
    order: number;
    fullName: string;
    email?: string | null;
    affiliation?: string | null;
    country?: string | null;
    orcid?: string | null;
    isCorresponding: boolean;
  }>;
  references: Array<{
    id: number;
    order: number;
    rawText: string;
    doiUrl?: string | null;
  }>;
  galleys: Array<{
    id: number;
    label: string;
    type: string;
    fileName?: string | null;
    pageCount: number;
    downloads: number;
  }>;
}

const CITATION_FORMATS: CitationFormat[] = [
  "APA",
  "IEEE",
  "Chicago",
  "Harvard",
  "MLA",
  "Vancouver",
];

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export function ArticleDetailClient({ article }: { article: ArticleDetailViewData }) {
  const [citeFormat, setCiteFormat] = useState<CitationFormat>("APA");
  const [copied, setCopied] = useState(false);
  const [views, setViews] = useState(article.abstractViews);

  useEffect(() => {
    trackGaEvent("view_article_abstract", {
      article_id: article.id,
      article_title: article.title,
      doi: article.doi || undefined,
    });
    const key = `jip_viewed_${article.id}`;
    if (typeof window !== "undefined" && !sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      fetch(`/api/articles/${article.id}?trackView=1`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (d?.article?.abstractViews) setViews(d.article.abstractViews + 1);
        })
        .catch(() => {});
    }
  }, [article.id, article.title, article.doi]);

  // Build unique numbered affiliations map for superscript indices
  const affiliationIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    let counter = 1;
    for (const a of article.authors) {
      const aff = (a.affiliation || "").trim();
      if (aff && !map.has(aff)) {
        map.set(aff, counter++);
      }
    }
    return map;
  }, [article.authors]);

  const correspondingAuthors = article.authors.filter((a) => a.isCorresponding && a.email);
  const pdfGalley = article.galleys.find((g) => g.type === "PDF");

  const citable = useMemo(
    () => ({
      id: article.id,
      title: article.title,
      subtitle: article.subtitle,
      doi: article.doi,
      pages: article.pages,
      abstract: article.abstract,
      keywords: JSON.stringify(article.keywords),
      publishedAt: article.publishedAt,
      volume: article.issue?.volume ?? 14,
      number: article.issue?.number ?? 3,
      year: article.issue?.year ?? 2026,
      authors: article.authors,
    }),
    [article]
  );

  const formattedCitation = useMemo(
    () => formatCitation(citable, citeFormat),
    [citable, citeFormat]
  );

  function downloadFile(content: string, filename: string, mime: string, exportFormat: string) {
    trackGaEvent("export_citation", {
      article_id: article.id,
      citation_format: exportFormat,
      doi: article.doi || undefined,
    });
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyCitation() {
    try {
      await navigator.clipboard.writeText(formattedCitation);
      trackGaEvent("export_citation", {
        article_id: article.id,
        citation_format: citeFormat,
        doi: article.doi || undefined,
      });
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard permissions
    }
  }

  const pubYear = article.publishedAt
    ? new Date(article.publishedAt).getFullYear()
    : article.issue?.year ?? 2026;

  return (
    <div className="page page_article">
      <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
        <ol>
          <li>
            <Link href={BASE_PATH}>Home</Link>
            <span className="separator">/</span>
          </li>
          <li>
            <Link href={`${BASE_PATH}/issue/archive`}>Archives</Link>
            <span className="separator">/</span>
          </li>
          {article.issue && (
            <li>
              <Link href={`${BASE_PATH}/issue/view/${article.issue.id}`}>
                {article.issue.title}
              </Link>
              <span className="separator">/</span>
            </li>
          )}
          <li className="current" aria-current="page">
            <span>{article.section}</span>
          </li>
        </ol>
      </nav>

      <article className="obj_article_details">
        <h1 className="my-1.5 mb-[22px] px-5 py-4 border-l-4 border-[#c9a227] bg-[#eceefc] rounded-r-[12px] font-display text-[clamp(20px,2.6vw,26px)] font-bold leading-[1.3] text-[#0f14b6] text-left">
          {article.title}
          {article.subtitle ? `: ${article.subtitle}` : ""}
        </h1>

        <div className="flex flex-col md:flex-row items-start gap-6">
          {/* LEFT MAIN ENTRY */}
          <div className="flex-1 min-w-0 w-full">
            {/* Authors */}
            <section className="mb-4">
              <h2 className="pkp_screen_reader">Authors</h2>
              <ul className="grid grid-cols-1 gap-1.5 m-0 p-0 list-none">
                {article.authors.map((author) => {
                  const aff = (author.affiliation || "").trim();
                  const affNum = aff ? affiliationIndexMap.get(aff) : undefined;
                  return (
                    <li
                      key={author.id}
                      className="relative py-2 pl-[42px] pr-3 border border-[#e4e2ec] rounded-[12px] bg-white shadow-[0_8px_18px_-16px_rgba(21,15,69,0.3)]"
                    >
                      <span className="absolute left-3 top-2.5 grid place-items-center w-[22px] h-[22px] rounded-full bg-[#eceefc] text-[#0f14b6]">
                        <User size={11} />
                      </span>
                      <span className="block font-display text-[14px] font-bold leading-[1.3] text-[#1d1d2b]">
                        <Link
                          href={`${BASE_PATH}/search?author=${encodeURIComponent(author.fullName)}`}
                          className="text-[#1d1d2b] hover:text-[#0f14b6] hover:underline no-underline"
                        >
                          {author.fullName}
                        </Link>
                        {affNum && (
                          <sup className="ml-0.5 text-[10px] font-bold text-[#0f14b6]">
                            {affNum}
                          </sup>
                        )}
                        {author.isCorresponding && (
                          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[#f7efd2] px-2 py-0.5 text-[10px] font-semibold text-[#8a6a0e]">
                            Corresponding
                          </span>
                        )}
                      </span>
                      {aff && (
                        <span className="block mt-0.5 font-serif italic text-[12.5px] leading-[1.4] text-[#5d5f73] text-left">
                          {affNum ? `${affNum}. ` : ""}
                          {aff}
                        </span>
                      )}
                      {author.orcid && (
                        <span className="block mt-1">
                          <a
                            href={
                              author.orcid.startsWith("http")
                                ? author.orcid
                                : `https://orcid.org/${author.orcid}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-display text-[11.5px] font-medium text-[#5d5f73] hover:text-[#0f14b6] no-underline"
                          >
                            <span className="grid place-items-center w-[15px] h-[15px] rounded-full bg-[#a6ce39] text-white text-[8px] font-bold">
                              iD
                            </span>
                            <span>{author.orcid}</span>
                          </a>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>

              {correspondingAuthors.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[10px] border border-[#e4e2ec] bg-[#f7f7fd] px-3 py-2 text-[12.5px] font-display">
                  <Mail size={13} className="text-[#0f14b6]" />
                  <span className="font-bold text-[#0f14b6] uppercase text-[11px] tracking-wider">
                    Correspondence Email:
                  </span>
                  {correspondingAuthors.map((ca) => (
                    <a
                      key={ca.id}
                      href={`mailto:${ca.email}`}
                      className="text-[#1a2fd6] font-semibold hover:underline break-all"
                    >
                      {ca.email}
                    </a>
                  ))}
                </div>
              )}
            </section>

            {/* DOI */}
            {article.doi && (
              <section className="flex flex-col sm:flex-row sm:items-baseline gap-2.5 px-3 py-2 rounded-[10px] bg-[#eef1fb] mb-1.5">
                <h2 className="flex-none inline-flex items-center gap-1.5 m-0 font-display text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#0f14b6]">
                  <KeyRound size={13} className="text-[#c9a227]" />
                  <span>DOI:</span>
                </h2>
                <span className="value">
                  <a
                    href={`https://doi.org/${article.doi}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-display text-[13px] font-semibold text-[#0f14b6] break-all no-underline hover:underline hover:decoration-[#c9a227]"
                  >
                    https://doi.org/{article.doi}
                  </a>
                </span>
              </section>
            )}

            {/* Keywords */}
            {article.keywords.length > 0 && (
              <section className="flex flex-col sm:flex-row sm:items-baseline gap-2.5 px-3 py-2 rounded-[10px] bg-[#eef1fb] mb-[22px]">
                <h2 className="flex-none inline-flex items-center gap-1.5 m-0 font-display text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#0f14b6]">
                  <Tag size={13} className="text-[#c9a227]" />
                  <span>Keywords:</span>
                </h2>
                <span className="text-[14px] leading-normal text-[#1d1d2b] text-left">
                  {article.keywords.join(", ")}
                </span>
              </section>
            )}

            {/* Abstract */}
            <section className="mb-6">
              <h2 className="flex items-center gap-2.5 m-0 mb-2.5 font-display text-[14px] font-bold tracking-[0.12em] uppercase text-[#0f14b6]">
                <span className="grid place-items-center w-7 h-7 rounded-[8px] bg-[#0f14b6] text-[#f5c518]">
                  <FileText size={13} />
                </span>
                <span>Abstract</span>
                <span className="flex-1 h-px bg-[#e4e2ec]" />
              </h2>
              <div className="text-[15.5px] leading-[1.6] text-justify italic text-[#1d1d2b]">
                <p className="m-0">{article.abstract}</p>
              </div>
            </section>

            {/* References */}
            {article.references.length > 0 && (
              <section className="pt-2">
                <h2 className="flex items-center gap-2.5 m-0 mb-2.5 font-display text-[14px] font-bold tracking-[0.12em] uppercase text-[#0f14b6]">
                  <span className="grid place-items-center w-7 h-7 rounded-[8px] bg-[#0f14b6] text-[#f5c518]">
                    <BookOpen size={13} />
                  </span>
                  <span>References ({article.references.length})</span>
                  <span className="flex-1 h-px bg-[#e4e2ec]" />
                </h2>
                <div className="max-h-[1100px] overflow-y-auto pr-2.5 border-b border-[#e4e2ec]">
                  {article.references.map((ref) => {
                    const textWithoutUrl = ref.doiUrl
                      ? ref.rawText.replace(ref.doiUrl, "").trim()
                      : ref.rawText;
                    return (
                      <p
                        key={ref.id}
                        className="m-0 py-1.5 pl-9 -indent-9 border-b border-dashed border-[#e6e4ef] text-[13.5px] leading-[1.5] text-justify"
                      >
                        {textWithoutUrl}{" "}
                        {ref.doiUrl && (
                          <a
                            href={ref.doiUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="break-all text-[#0f14b6] underline decoration-[#aab1ee] hover:decoration-[#c9a227]"
                          >
                            {ref.doiUrl}
                          </a>
                        )}
                      </p>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* RIGHT ENTRY DETAILS COLUMN (262px) */}
          <div className="w-full md:w-[262px] flex-none space-y-3.5">
            {/* Issue Cover & Action Buttons */}
            <div className="rounded-[14px] border border-[#e4e2ec] bg-white p-3 shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)]">
              <div className="mb-3 overflow-hidden rounded-lg border-2 border-[#c9a227]/70 w-[140px] mx-auto">
                <img
                  src={article.issue?.coverImage || "/uploads/synced/theme/journal-cover.webp"}
                  alt={article.issue?.title || "Jurnal Ilmiah Peuradeun"}
                  className="w-full h-auto block"
                />
              </div>
              <div className="flex flex-col gap-2">
                {pdfGalley ? (
                  <Link
                    href={`${BASE_PATH}/article/view/${article.id}/${pdfGalley.id}`}
                    className="obj_galley_link pdf justify-center py-2.5 text-[12.5px]"
                  >
                    <FileDown size={15} />
                    <span>FULL PDF</span>
                  </Link>
                ) : (
                  <span className="text-xs text-center text-[#5d5f73] font-display">
                    PDF Galley pending
                  </span>
                )}
                {pdfGalley && (
                  <a
                    href={`${BASE_PATH}/article/download/${article.id}/${pdfGalley.id}`}
                    onClick={() =>
                      trackGaEvent("download_full_pdf", {
                        article_id: article.id,
                        galley_id: pdfGalley.id,
                        article_title: article.title,
                      })
                    }
                    className="obj_galley_link file justify-center py-2 text-[12px]"
                  >
                    <Download size={14} />
                    <span>DOWNLOAD PDF</span>
                  </a>
                )}
              </div>
            </div>

            {/* Published / History Dates */}
            <div className="rounded-[14px] border border-[#e4e2ec] bg-white overflow-hidden shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)]">
              <h2 className="flex items-center gap-2 m-0 px-3.5 py-2 border-b-[3px] border-[#c9a227] bg-[#0f14b6] font-display text-[11.5px] font-bold tracking-[0.12em] uppercase text-white">
                <Calendar size={13} className="text-[#f5c518]" />
                <span>Published</span>
              </h2>
              <div className="px-3.5 py-2.5 text-[13px] space-y-1.5 font-display">
                <div className="flex justify-between">
                  <span className="text-[#5d5f73]">Received:</span>
                  <strong className="text-[#1d1d2b] tabular-nums">{formatShortDate(article.receivedAt)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5d5f73]">Accepted:</span>
                  <strong className="text-[#1d1d2b] tabular-nums">{formatShortDate(article.acceptedAt)}</strong>
                </div>
                <div className="flex justify-between border-t border-[#e4e2ec] pt-1.5">
                  <span className="text-[#0f14b6] font-bold">Published:</span>
                  <strong className="text-[#0f14b6] tabular-nums">{formatShortDate(article.publishedAt)}</strong>
                </div>
                {article.pages && (
                  <div className="flex justify-between">
                    <span className="text-[#5d5f73]">Pages:</span>
                    <strong className="text-[#1d1d2b] tabular-nums">{article.pages}</strong>
                  </div>
                )}
              </div>
            </div>

            {/* How to Cite */}
            <div className="rounded-[14px] border border-[#e4e2ec] bg-white overflow-hidden shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)]">
              <h2 className="flex items-center gap-2 m-0 px-3.5 py-2 border-b-[3px] border-[#c9a227] bg-[#0f14b6] font-display text-[11.5px] font-bold tracking-[0.12em] uppercase text-white">
                <Quote size={13} className="text-[#f5c518]" />
                <span>How to Cite</span>
              </h2>
              <div className="p-3.5 space-y-2.5">
                <div className="border-l-[3px] border-[#c9a227] bg-[#f7f7fd] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#1d1d2b] text-left break-words">
                  {formattedCitation}
                </div>

                <div>
                  <label
                    htmlFor="citation-style-select"
                    className="block font-display text-[10.5px] font-bold uppercase tracking-wider text-[#5d5f73] mb-1"
                  >
                    Citation Format
                  </label>
                  <select
                    id="citation-style-select"
                    value={citeFormat}
                    onChange={(e) => setCiteFormat(e.target.value as CitationFormat)}
                    className="w-full rounded-lg border border-[#dcdde6] bg-white px-2.5 py-1.5 font-display text-[12px] font-semibold text-[#0f14b6]"
                  >
                    {CITATION_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt} Style
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={copyCitation}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0f14b6] px-2.5 py-1 font-display text-[11px] font-bold text-[#0f14b6] hover:bg-[#0f14b6] hover:text-white transition-colors"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        generateBibtex(citable),
                        `jip-article-${article.id}.bib`,
                        "application/x-bibtex",
                        "BibTeX"
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#eceefc] px-2.5 py-1 font-display text-[11px] font-bold text-[#0f14b6] hover:bg-[#c9a227] hover:text-[#221864] transition-colors"
                  >
                    <Download size={11} />
                    <span>BibTeX (.bib)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        generateRis(citable),
                        `jip-article-${article.id}.ris`,
                        "application/x-research-info-systems",
                        "RIS"
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#eceefc] px-2.5 py-1 font-display text-[11px] font-bold text-[#0f14b6] hover:bg-[#c9a227] hover:text-[#221864] transition-colors"
                  >
                    <Download size={11} />
                    <span>EndNote/Zotero (.ris)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Issue & Section */}
            <div className="rounded-[14px] border border-[#e4e2ec] bg-white overflow-hidden shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)]">
              {article.issue && (
                <div>
                  <h2 className="flex items-center gap-2 m-0 px-3.5 py-2 border-b-[3px] border-[#c9a227] bg-[#0f14b6] font-display text-[11.5px] font-bold tracking-[0.12em] uppercase text-white">
                    <BookOpen size={13} className="text-[#f5c518]" />
                    <span>Issue</span>
                  </h2>
                  <div className="px-3.5 py-2.5 text-[13.5px]">
                    <Link
                      href={`${BASE_PATH}/issue/view/${article.issue.id}`}
                      className="font-bold text-[#0f14b6] no-underline hover:underline hover:decoration-[#c9a227]"
                    >
                      {article.issue.title}
                    </Link>
                  </div>
                </div>
              )}
              <div>
                <h2 className="flex items-center gap-2 m-0 px-3.5 py-2 border-b-[3px] border-[#c9a227] bg-[#0f14b6] font-display text-[11.5px] font-bold tracking-[0.12em] uppercase text-white">
                  <FolderOpen size={13} className="text-[#f5c518]" />
                  <span>Section</span>
                </h2>
                <div className="px-3.5 py-2.5 text-[13.5px] text-[#1d1d2b]">{article.section}</div>
              </div>
            </div>

            {/* Article Metrics */}
            <div className="rounded-[14px] border border-[#e4e2ec] bg-white overflow-hidden shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)]">
              <h2 className="flex items-center gap-2 m-0 px-3.5 py-2 border-b-[3px] border-[#c9a227] bg-[#0f14b6] font-display text-[11.5px] font-bold tracking-[0.12em] uppercase text-white">
                <BarChart3 size={13} className="text-[#f5c518]" />
                <span>Article Metrics</span>
              </h2>
              <div className="grid grid-cols-2 gap-2 p-3 font-display">
                <div className="rounded-lg bg-[#eceefc] p-2 text-center">
                  <div className="text-[10px] uppercase font-bold text-[#5d5f73]">Abstract Views</div>
                  <div className="text-[18px] font-bold text-[#0f14b6] tabular-nums">{views}</div>
                </div>
                <div className="rounded-lg bg-[#f7efd2] p-2 text-center">
                  <div className="text-[10px] uppercase font-bold text-[#8a6a0e]">PDF Downloads</div>
                  <div className="text-[18px] font-bold text-[#1d1d2b] tabular-nums">
                    {article.pdfDownloads}
                  </div>
                </div>
              </div>
            </div>

            {/* License */}
            <div className="rounded-[14px] border border-[#e4e2ec] bg-white overflow-hidden shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)]">
              <h2 className="flex items-center gap-2 m-0 px-3.5 py-2 border-b-[3px] border-[#c9a227] bg-[#0f14b6] font-display text-[11.5px] font-bold tracking-[0.12em] uppercase text-white">
                <Scale size={13} className="text-[#f5c518]" />
                <span>License</span>
              </h2>
              <div className="p-3.5 space-y-2 text-[12.5px] leading-[1.5] text-[#3c3e52] text-left">
                <p className="m-0">
                  Copyright (c) {pubYear}{" "}
                  {article.authors.map((a) => a.fullName).join(", ")} (Author)
                </p>
                <a
                  rel="license noopener noreferrer"
                  href={EXTERNAL_LINKS.ccBySa}
                  target="_blank"
                  className="inline-block"
                >
                  <img
                    src="/uploads/synced/theme/cc-by-sa.webp"
                    alt="Creative Commons License"
                    width={88}
                    height={31}
                  />
                </a>
                <p className="m-0">
                  This work is licensed under a{" "}
                  <a
                    href={EXTERNAL_LINKS.ccBySa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0f14b6] font-semibold no-underline hover:underline"
                  >
                    Creative Commons Attribution-ShareAlike 4.0 International License
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
