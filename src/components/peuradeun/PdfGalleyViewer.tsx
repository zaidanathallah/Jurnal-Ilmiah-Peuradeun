"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";

export function PdfGalleyViewer({
  articleId,
  galleyId,
  title,
}: {
  articleId: number;
  galleyId: number;
  title: string;
  pageCount?: number | null;
  doi?: string | null;
}) {
  const inlinePdfUrl = `${BASE_PATH}/article/download/${articleId}/${galleyId}?inline=1`;
  const downloadPdfUrl = `${BASE_PATH}/article/download/${articleId}/${galleyId}`;
  const viewerSrc = `/pdfjs/viewer.html?file=${encodeURIComponent(inlinePdfUrl)}`;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#404045]">
      <header className="header_view">
        <Link
          href={`${BASE_PATH}/article/view/${articleId}`}
          className="return"
          title="Return to Article Details"
          aria-label="Return to Article Details"
        >
          <ArrowLeft size={14} strokeWidth={2.4} aria-hidden="true" />
        </Link>

        <Link
          href={`${BASE_PATH}/article/view/${articleId}`}
          className="title"
          title={title}
        >
          {title}
        </Link>

        <a
          href={downloadPdfUrl}
          className="download"
          download
          aria-label="Download PDF"
        >
          <Download size={14} strokeWidth={2.4} aria-hidden="true" />
          <span className="label">Download</span>
        </a>
      </header>

      <div className="flex-1 w-full relative overflow-hidden">
        <iframe
          title={`PDF Viewer - ${title}`}
          src={viewerSrc}
          className="w-full h-full border-0 block bg-[#404045]"
          allowFullScreen
        />
      </div>
    </div>
  );
}
