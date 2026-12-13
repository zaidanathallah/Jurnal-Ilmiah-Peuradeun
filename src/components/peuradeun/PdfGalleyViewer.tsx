"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Download, ExternalLink } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";
import { trackGaEvent } from "@/lib/analytics";

interface PdfGalleyViewerProps {
  articleId: number;
  galleyId: number;
  title: string;
  pageCount: number;
  doi?: string | null;
}

export function PdfGalleyViewer({
  articleId,
  galleyId,
  title,
  pageCount,
  doi,
}: PdfGalleyViewerProps) {
  const inlinePdfUrl = `${BASE_PATH}/article/download/${articleId}/${galleyId}?inline=1`;
  const downloadPdfUrl = `${BASE_PATH}/article/download/${articleId}/${galleyId}`;

  useEffect(() => {
    trackGaEvent("view_full_pdf", {
      article_id: articleId,
      galley_id: galleyId,
      article_title: title,
      doi: doi || undefined,
    });
  }, [articleId, galleyId, title, doi]);

  return (
    <div className="flex flex-col h-screen w-screen bg-[#2e3038] overflow-hidden">
      <header className="header_view flex items-center justify-between gap-2 sm:gap-3 h-[46px] px-2 sm:px-3 bg-[#0f14b6] border-b-[3px] border-[#c9a227] text-white flex-none">
        <Link
          href={`${BASE_PATH}/article/view/${articleId}`}
          className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-white/15 px-2.5 sm:px-3 py-1.5 font-display text-[11px] sm:text-[12px] font-bold text-white no-underline hover:bg-[#c9a227] hover:text-[#221864] transition-colors flex-none whitespace-nowrap"
        >
          <ArrowLeft size={14} />
          <span className="sm:hidden">Article</span>
          <span className="hidden sm:inline">Return to Article Details</span>
        </Link>

        <Link
          href={`${BASE_PATH}/article/view/${articleId}`}
          className="title flex-1 min-w-0 truncate font-display text-[12px] sm:text-[13.5px] font-bold text-white no-underline hover:text-[#f1d27a]"
          title={title}
        >
          {title}
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-none">
          {pageCount > 0 && (
            <span className="hidden sm:inline-block rounded-full bg-[#0a0e86] px-2.5 py-1 font-display text-[11px] font-semibold text-[#f1d27a]">
              {pageCount} pages
            </span>
          )}
          {doi && (
            <a
              href={`https://doi.org/${doi}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-display text-[11px] font-semibold text-white no-underline hover:bg-white/20"
            >
              <ExternalLink size={11} />
              <span>DOI</span>
            </a>
          )}
          <a
            href={downloadPdfUrl}
            download
            onClick={() =>
              trackGaEvent("download_full_pdf", {
                article_id: articleId,
                galley_id: galleyId,
                article_title: title,
              })
            }
            className="download inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-white px-2.5 sm:px-3.5 py-1.5 font-display text-[11px] sm:text-[12px] font-bold text-[#0f14b6] no-underline hover:bg-[#c9a227] hover:text-[#221864] transition-colors whitespace-nowrap"
          >
            <Download size={14} />
            <span className="label">Download</span>
          </a>
        </div>
      </header>

      <div id="pdfCanvasContainer" className="galley_view flex-1 w-full h-full bg-[#525659]">
        <iframe
          src={inlinePdfUrl}
          className="w-full h-full border-0"
          title={`FULL PDF of ${title}`}
          allowFullScreen
        />
      </div>
    </div>
  );
}
