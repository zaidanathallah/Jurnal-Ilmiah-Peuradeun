"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search as SearchIcon, Filter, RotateCcw } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";
import { ArticleSummaryCard, type ArticleSummaryData } from "./ArticleSummaryCard";

interface SearchClientProps {
  initialQ: string;
  initialAuthor: string;
  initialAfter: string;
  initialBefore: string;
  results: ArticleSummaryData[];
}

export function SearchClient({
  initialQ,
  initialAuthor,
  initialAfter,
  initialBefore,
  results,
}: SearchClientProps) {
  const router = useRouter();
  const [q, setQ] = useState(initialQ);
  const [author, setAuthor] = useState(initialAuthor);
  const [after, setAfter] = useState(initialAfter);
  const [before, setBefore] = useState(initialBefore);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (author.trim()) params.set("author", author.trim());
    if (after) params.set("after", after);
    if (before) params.set("before", before);
    router.push(`${BASE_PATH}/search?${params.toString()}`);
  }

  function handleReset() {
    setQ("");
    setAuthor("");
    setAfter("");
    setBefore("");
    router.push(`${BASE_PATH}/search`);
  }

  return (
    <div className="page page_search">
      <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
        <ol>
          <li>
            <Link href={BASE_PATH}>Home</Link>
            <span className="separator">/</span>
          </li>
          <li className="current" aria-current="page">
            <span>Search</span>
          </li>
        </ol>
      </nav>

      <h1 className="jip-page-banner">Search</h1>

      <form onSubmit={handleSubmit} className="space-y-4 mb-6">
        <div className="flex gap-2">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, abstract, keywords, affiliation, DOI, or full text..."
            className="flex-1 rounded-xl border border-[#dcdde6] bg-white px-4 py-2.5 text-[14px] text-[#1d1d2b] focus:border-[#0f14b6] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0f14b6] px-5 py-2.5 font-display text-[13px] font-bold text-white hover:bg-[#c9a227] hover:text-[#221864] transition-colors"
          >
            <SearchIcon size={15} />
            <span>Search</span>
          </button>
        </div>

        <fieldset className="rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-4">
          <legend className="inline-flex items-center gap-1.5 px-2 font-display text-[11px] font-bold uppercase tracking-wider text-[#0f14b6]">
            <Filter size={12} className="text-[#c9a227]" />
            <span>Advanced Filters</span>
          </legend>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-1">
            <div>
              <label className="block font-display text-[11.5px] font-semibold text-[#5d5f73] mb-1">
                By Author
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author name..."
                className="w-full rounded-lg border border-[#dcdde6] bg-white px-3 py-1.5 text-[13px]"
              />
            </div>
            <div>
              <label className="block font-display text-[11.5px] font-semibold text-[#5d5f73] mb-1">
                Published After
              </label>
              <input
                type="date"
                value={after}
                onChange={(e) => setAfter(e.target.value)}
                className="w-full rounded-lg border border-[#dcdde6] bg-white px-3 py-1.5 text-[13px]"
              />
            </div>
            <div>
              <label className="block font-display text-[11.5px] font-semibold text-[#5d5f73] mb-1">
                Published Before
              </label>
              <input
                type="date"
                value={before}
                onChange={(e) => setBefore(e.target.value)}
                className="w-full rounded-lg border border-[#dcdde6] bg-white px-3 py-1.5 text-[13px]"
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dcdde6] bg-white px-3 py-1 font-display text-[11.5px] font-semibold text-[#5d5f73] hover:text-[#0f14b6]"
            >
              <RotateCcw size={12} />
              <span>Reset Filters</span>
            </button>
          </div>
        </fieldset>
      </form>

      <div className="space-y-3">
        <div className="font-display text-[12px] font-bold uppercase tracking-wider text-[#5d5f73]">
          {results.length} {results.length === 1 ? "Result" : "Results"} Found
        </div>

        {results.length === 0 ? (
          <div className="rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-6 text-center text-[#5d5f73]">
            No Results
          </div>
        ) : (
          <ul className="cmp_article_list">
            {results.map((article) => (
              <li key={article.id}>
                <ArticleSummaryCard article={article} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
