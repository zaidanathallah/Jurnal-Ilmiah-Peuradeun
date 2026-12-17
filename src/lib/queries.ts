import { prisma } from "./prisma";

export function parseKeywords(raw: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((s) => String(s).trim()).filter(Boolean);
  } catch {
    // comma-separated fallback
  }
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function startPageNumber(pages?: string | null): number {
  if (!pages) return Number.MAX_SAFE_INTEGER;
  const match = pages.match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}

export function sortArticlesByPage<T extends { id: number; pages?: string | null }>(articles: T[]): T[] {
  return [...articles].sort((a, b) => {
    const diff = startPageNumber(a.pages) - startPageNumber(b.pages);
    return diff !== 0 ? diff : a.id - b.id;
  });
}

const SUMMARY_ARTICLE_SELECT = {
  id: true,
  title: true,
  subtitle: true,
  section: true,
  abstract: true,
  pages: true,
  doi: true,
  authors: {
    select: { id: true, fullName: true, affiliation: true },
    orderBy: { order: "asc" as const },
  },
  galleys: {
    select: { id: true, label: true, type: true },
  },
};

export async function getCurrentIssueWithArticles() {
  const current = await prisma.issue.findFirst({
    where: { isPublished: true, isCurrent: true },
    include: {
      articles: {
        where: { status: "PUBLISHED" },
        select: SUMMARY_ARTICLE_SELECT,
        orderBy: [{ id: "asc" }],
      },
    },
    orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
  });

  if (current) {
    return {
      ...current,
      articles: sortArticlesByPage(current.articles),
    };
  }

  const latest = await prisma.issue.findFirst({
    where: { isPublished: true },
    include: {
      articles: {
        where: { status: "PUBLISHED" },
        select: SUMMARY_ARTICLE_SELECT,
        orderBy: [{ id: "asc" }],
      },
    },
    orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
  });

  return latest ? { ...latest, articles: sortArticlesByPage(latest.articles) } : null;
}

export async function getIssueByIdWithArticles(issueId: number) {
  const issue = await prisma.issue.findFirst({
    where: {
      OR: [{ id: issueId }, { sourceId: issueId }, { upstreamId: String(issueId) }],
    },
    include: {
      articles: {
        where: { status: "PUBLISHED" },
        select: SUMMARY_ARTICLE_SELECT,
        orderBy: [{ id: "asc" }],
      },
    },
  });

  return issue ? { ...issue, articles: sortArticlesByPage(issue.articles) } : null;
}

export async function getStaticPageBySlug(slug: string) {
  return prisma.staticPage.findUnique({
    where: { slug },
  });
}

export async function getPublishedAnnouncements(limit = 20) {
  return prisma.announcement.findMany({
    where: { isPublished: true },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: limit,
  });
}

export const DASHBOARD_ARTICLE_SELECT = {
  id: true,
  sourceOrigin: true,
  upstreamUrl: true,
  title: true,
  subtitle: true,
  abstract: true,
  keywords: true,
  section: true,
  status: true,
  doi: true,
  pages: true,
  issueId: true,
  submitterId: true,
  manuscriptName: true,
  manuscriptPath: true,
  createdAt: true,
  publishedAt: true,
  issue: { select: { id: true, title: true, volume: true, number: true, year: true } },
  authors: { orderBy: { order: "asc" as const } },
  galleys: true,
  reviews: {
    include: { reviewer: { select: { id: true, fullName: true, email: true } } },
    orderBy: { createdAt: "desc" as const },
  },
  logs: { orderBy: { createdAt: "desc" as const }, take: 15 },
};

export async function getDashboardSubmissionsQueue(opts: {
  editorial: boolean;
  userId: string;
}) {
  if (opts.editorial) {
    const [pending, published] = await Promise.all([
      prisma.article.findMany({
        where: { status: { not: "PUBLISHED" } },
        select: DASHBOARD_ARTICLE_SELECT,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      }),
      prisma.article.findMany({
        where: { status: "PUBLISHED" },
        select: DASHBOARD_ARTICLE_SELECT,
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
        take: 80,
      }),
    ]);
    return [...pending, ...published];
  }

  return prisma.article.findMany({
    where: {
      OR: [
        { submitterId: opts.userId },
        { reviews: { some: { reviewerId: opts.userId } } },
      ],
    },
    select: DASHBOARD_ARTICLE_SELECT,
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  });
}
