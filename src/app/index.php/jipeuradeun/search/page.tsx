import React from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { SearchClient } from "@/components/peuradeun/SearchClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; author?: string; after?: string; before?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const author = (sp.author || "").trim();
  const after = (sp.after || "").trim();
  const before = (sp.before || "").trim();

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

  if (after || before) {
    const dateCond: Record<string, Date> = {};
    if (after) dateCond.gte = new Date(after);
    if (before) dateCond.lte = new Date(before);
    where.publishedAt = dateCond;
  }

  const hasFilter = Boolean(q || author || after || before);
  const results = hasFilter
    ? await prisma.article.findMany({
        where,
        include: {
          authors: { orderBy: { order: "asc" } },
          galleys: true,
        },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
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
