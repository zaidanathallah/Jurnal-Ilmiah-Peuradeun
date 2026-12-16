import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BookUser } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { BASE_PATH } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Author Index",
};

export default async function AuthorIndexPage() {
  const rows = await prisma.articleAuthor.findMany({
    where: { article: { status: "PUBLISHED" } },
    include: {
      article: { select: { id: true, title: true } },
    },
    orderBy: { fullName: "asc" },
  });

  // Group by unique author name
  const grouped = new Map<
    string,
    {
      fullName: string;
      affiliation: string | null;
      country: string | null;
      articles: Array<{ id: number; title: string }>;
    }
  >();

  for (const r of rows) {
    const key = r.fullName.trim();
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.articles.some((a) => a.id === r.article.id)) {
        existing.articles.push(r.article);
      }
      if (!existing.affiliation && r.affiliation) existing.affiliation = r.affiliation;
    } else {
      grouped.set(key, {
        fullName: key,
        affiliation: r.affiliation,
        country: r.country,
        articles: [r.article],
      });
    }
  }

  const authors = Array.from(grouped.values()).sort((a, b) =>
    a.fullName.localeCompare(b.fullName)
  );

  // Group alphabetically by first letter
  const byLetter = new Map<string, typeof authors>();
  for (const author of authors) {
    const letter = author.fullName.charAt(0).toUpperCase() || "#";
    const list = byLetter.get(letter) || [];
    list.push(author);
    byLetter.set(letter, list);
  }
  const letters = Array.from(byLetter.keys()).sort();

  return (
    <OjsShell>
      <div className="page page_authors">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>Author Index</span>
            </li>
          </ol>
        </nav>

        <h1 className="jip-page-banner flex items-center gap-2.5">
          <BookUser size={24} />
          <span>Author Index ({authors.length})</span>
        </h1>

        <div className="flex flex-wrap gap-1.5 mb-6">
          {letters.map((l) => (
            <a
              key={l}
              href={`#letter-${l}`}
              className="w-8 h-8 rounded-lg border border-[#c9cef7] bg-[#eceefc] font-display text-xs font-bold text-[#0f14b6] grid place-items-center no-underline hover:bg-[#0f14b6] hover:text-white"
            >
              {l}
            </a>
          ))}
        </div>

        <div className="space-y-6">
          {letters.map((l) => (
            <section key={l} id={`letter-${l}`} className="scroll-mt-6">
              <h2 className="font-display text-base font-bold text-[#0f14b6] border-b-2 border-[#c9a227] pb-1 mb-3">
                {l}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {byLetter.get(l)!.map((a) => (
                  <div
                    key={a.fullName}
                    className="rounded-xl border border-[#e4e2ec] bg-white p-3.5 shadow-[0_8px_18px_-14px_rgba(21,15,69,0.28)]"
                  >
                    <Link
                      href={`${BASE_PATH}/search?author=${encodeURIComponent(a.fullName)}`}
                      className="font-display text-[14px] font-bold text-[#0f14b6] no-underline hover:underline"
                    >
                      {a.fullName}
                    </Link>
                    {a.affiliation && (
                      <div className="text-[12.5px] italic text-[#5d5f73] mt-0.5">
                        {a.affiliation}
                      </div>
                    )}
                    <ul className="mt-2 space-y-1 pl-4 list-disc text-[12px] text-[#1d1d2b]">
                      {a.articles.map((art) => (
                        <li key={art.id}>
                          <Link
                            href={`${BASE_PATH}/article/view/${art.id}`}
                            className="text-[#1a2fd6] no-underline hover:underline"
                          >
                            {art.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </OjsShell>
  );
}
