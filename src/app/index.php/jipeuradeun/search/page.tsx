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

function buildDateFromParts(
  year?: string,
  month?: string,
  day?: string,
  isEndOfRange = false
): Date | null {
  const yStr = (year || "").trim();
  if (!/^\d{4}$/.test(yStr)) return null;
  const y = Number(yStr);
  const mRaw = (month || "").trim();
  const mNum = /^\d{1,2}$/.test(mRaw) ? Math.min(12, Math.max(1, Number(mRaw))) : isEndOfRange ? 12 : 1;
  const dRaw = (day || "").trim();
  const maxDayInMonth = new Date(Date.UTC(y, mNum, 0)).getUTCDate();
  const dNum = /^\d{1,2}$/.test(dRaw)
    ? Math.min(maxDayInMonth, Math.max(1, Number(dRaw)))
    : isEndOfRange
      ? maxDayInMonth
      : 1;
  const iso = `${yStr}-${String(mNum).padStart(2, "0")}-${String(dNum).padStart(2, "0")}${
    isEndOfRange ? "T23:59:59.999Z" : "T00:00:00.000Z"
  }`;
  return parseSafeDate(iso);
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    query?: string;
    author?: string;
    authors?: string;
    after?: string;
    before?: string;
    dateFromYear?: string;
    dateFromMonth?: string;
    dateFromDay?: string;
    dateToYear?: string;
    dateToMonth?: string;
    dateToDay?: string;
  }>;
}) {
  const sp = await searchParams;
  const q = (sp.query ?? sp.q ?? "").trim().slice(0, 200);
  const author = (sp.authors ?? sp.author ?? "").trim().slice(0, 150);
  const afterDate =
    parseSafeDate(sp.after) ||
    buildDateFromParts(sp.dateFromYear, sp.dateFromMonth, sp.dateFromDay, false);
  const beforeDate =
    parseSafeDate(sp.before) ||
    buildDateFromParts(sp.dateToYear, sp.dateToMonth, sp.dateToDay, true);

  const afterIso = parseSafeDate(sp.after)?.toISOString().slice(0, 10) || "";
  const beforeIso = parseSafeDate(sp.before)?.toISOString().slice(0, 10) || "";

  const fromYear = (sp.dateFromYear || (afterIso ? afterIso.slice(0, 4) : "")).trim();
  const fromMonth = (
    sp.dateFromMonth || (afterIso ? String(Number(afterIso.slice(5, 7))) : "")
  ).trim();
  const fromDay = (
    sp.dateFromDay || (afterIso ? String(Number(afterIso.slice(8, 10))) : "")
  ).trim();

  const toYear = (sp.dateToYear || (beforeIso ? beforeIso.slice(0, 4) : "")).trim();
  const toMonth = (
    sp.dateToMonth || (beforeIso ? String(Number(beforeIso.slice(5, 7))) : "")
  ).trim();
  const toDay = (
    sp.dateToDay || (beforeIso ? String(Number(beforeIso.slice(8, 10))) : "")
  ).trim();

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
          section: true,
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
        initialFromYear={fromYear}
        initialFromMonth={fromMonth}
        initialFromDay={fromDay}
        initialToYear={toYear}
        initialToMonth={toMonth}
        initialToDay={toDay}
        hasFilter={hasFilter}
        results={results}
      />
    </OjsShell>
  );
}
