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

export async function getCurrentIssueWithArticles() {
  const current = await prisma.issue.findFirst({
    where: { isPublished: true, isCurrent: true },
    include: {
      articles: {
        where: { status: "PUBLISHED" },
        include: {
          authors: { orderBy: { order: "asc" } },
          galleys: true,
        },
        orderBy: [{ pages: "asc" }, { id: "asc" }],
      },
    },
    orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
  });

  if (current) return current;

  return prisma.issue.findFirst({
    where: { isPublished: true },
    include: {
      articles: {
        where: { status: "PUBLISHED" },
        include: {
          authors: { orderBy: { order: "asc" } },
          galleys: true,
        },
        orderBy: [{ pages: "asc" }, { id: "asc" }],
      },
    },
    orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
  });
}

export async function getIssueByIdWithArticles(issueId: number) {
  return prisma.issue.findUnique({
    where: { id: issueId },
    include: {
      articles: {
        where: { status: "PUBLISHED" },
        include: {
          authors: { orderBy: { order: "asc" } },
          galleys: true,
        },
        orderBy: [{ pages: "asc" }, { id: "asc" }],
      },
    },
  });
}

export async function getStaticPageBySlug(slug: string) {
  return prisma.staticPage.findUnique({
    where: { slug },
  });
}
