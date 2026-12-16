import React from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { parseSafeDate } from "@/lib/security";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { SearchClient } from "@/components/peuradeun/SearchClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Search",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; author?: string; after?: string; before?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q || "").trim().slice(0, 200);
  const author = (sp.author || "").trim().slice(0, 150);
  const afterDate = parseSafeDate(sp.after);
  const beforeDate = parseSafeDate(sp.before);
  const after = afterDate ? afterDate.toISOString().slice(0, 10) : "";
  const before = beforeDate ? beforeDate.toISOString().slice(0, 10) : "";

  const where: Record<string, unknown> = { status: "PUBLISHED" };

  if (q) {
    where.OR = [
      { title: { contains: q } },
      { subtitle: { contains: q } },
      { abstract: { contains: q } },
      { keywords: { contains: q } },
      { fullTextIndex: { contains: q } },
      { doi: { contains: q } },
      {
        authors: {
          some: {
            OR: [{ fullName: { contains: q } }, { affiliation: { contains: q } }],
          },
        },
      },
    ];
  }

  if (author) {
    where.authors = {
      some: {
        fullName: { contains: author },
      },
    };
  }

  if (afterDate || beforeDate) {
    const dateCond: Record<string, Date> = {};
    if (afterDate) dateCond.gte = afterDate;
    if (beforeDate) dateCond.lte = beforeDate;
    where.publishedAt = dateCond;
  }

  const hasFilter = Boolean(q || author || afterDate || beforeDate);
  const results = hasFilter
    ? await prisma.article.findMany({
        where,
        select: {
          id: true,
          title: true,
          subtitle: true,
          abstract: true,
          pages: true,
          doi: true,
          authors: {
            select: { id: true, fullName: true, affiliation: true },
            orderBy: { order: "asc" },
          },
          galleys: {
            select: { id: true, label: true, type: true },
          },
        },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
        take: 100,
      })
    : [];

  return (
    <OjsShell>
      <SearchClient
        initialQ={q}
        initialAuthor={author}
        initialAfter={after}
        initialBefore={before}
        results={results}
      />
    </OjsShell>
  );
}
