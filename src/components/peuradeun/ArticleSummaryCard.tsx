"use client";

import React, { useState } from "react";
import Link from "next/link";
import { FileText, FileDown } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";

export interface ArticleSummaryData {
  id: number;
  title: string;
  subtitle?: string | null;
  abstract: string;
  pages?: string | null;
  doi?: string | null;
  authors: Array<{
    id?: number;
    fullName: string;
    affiliation?: string | null;
  }>;
  galleys: Array<{
    id: number;
    label: string;
    type: string;
  }>;
}

export function ArticleSummaryCard({ article }: { article: ArticleSummaryData }) {
  const [showAbstract, setShowAbstract] = useState(false);

  const pdfGalley = article.galleys.find((g) => g.type === "PDF") || article.galleys[0];
  const fullTitle = article.subtitle ? `${article.title}: ${article.subtitle}` : article.title;

  return (
    <div className="obj_article_summary">
      <h4 className="title">
        <Link id={`article-${article.id}`} href={`${BASE_PATH}/article/view/${article.id}`}>
          {fullTitle}
        </Link>
      </h4>

      <div className="authors">
        <span className="flex-none mt-[2px]" aria-hidden="true">
          <svg viewBox="0 0 24 18" className="w-[18px] h-[14px]">
            <circle cx="6" cy="5" r="3" fill="#c9a227" />
            <path d="M0.5 15c0-3.3 2.5-5.6 5.5-5.6s5.5 2.3 5.5 5.6z" fill="#c9a227" />
            <circle cx="18" cy="5" r="3" fill="#2fa36b" />
            <path d="M12.5 15c0-3.3 2.5-5.6 5.5-5.6s5.5 2.3 5.5 5.6z" fill="#2fa36b" />
            <circle cx="12" cy="6.2" r="3.6" fill="#0f14b6" stroke="#fff" strokeWidth="1.2" />
            <path d="M5.2 17.4c0-4 3-6.6 6.8-6.6s6.8 2.6 6.8 6.6z" fill="#0f14b6" stroke="#fff" strokeWidth="1.2" />
          </svg>
        </span>
        <span>
          {article.authors.map((a, idx) => (
            <React.Fragment key={`${a.fullName}-${idx}`}>
              <Link
                href={`${BASE_PATH}/search?author=${encodeURIComponent(a.fullName)}`}
                className="text-[#3c3e52] hover:text-[#0f14b6] hover:underline no-underline"
              >
                {a.fullName}
              </Link>
              {idx < article.authors.length - 1 ? ", " : ""}
            </React.Fragment>
          ))}{" "}
          (Author)
        </span>
      </div>

      {article.pages && <div className="pages">{article.pages}</div>}

      <ul className="galleys_links">
        <li>
          <button
            type="button"
            onClick={() => setShowAbstract((v) => !v)}
            className="obj_galley_link file"
            aria-expanded={showAbstract}
          >
            <FileText size={12} />
            <span>ABSTRACT</span>
          </button>
        </li>
        {pdfGalley && (
          <li>
            <Link
              className="obj_galley_link pdf"
              href={`${BASE_PATH}/article/view/${article.id}/${pdfGalley.id}`}
            >
              <FileDown size={12} />
              <span>FULL PDF</span>
            </Link>
          </li>
        )}
      </ul>

      {showAbstract && (
        <div className="col-span-full mt-3 rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-3.5 text-[13px] leading-relaxed text-[#1d1d2b]">
          <p className="italic m-0 text-justify">{article.abstract}</p>
          <div className="mt-2 flex items-center justify-between text-[11.5px] font-display">
            {article.doi && (
              <span className="text-[#5d5f73]">
                DOI: <strong className="text-[#0f14b6]">{article.doi}</strong>
              </span>
            )}
            <Link
              href={`${BASE_PATH}/article/view/${article.id}`}
              className="font-bold text-[#0f14b6] hover:underline ml-auto"
            >
              Open Full Article Page &rarr;
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
