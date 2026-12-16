import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { getStorageUsageStats } from "@/lib/storage";
import { getUpstreamBaseUrl } from "@/lib/upstream-sync";
import { detectPdfCompressorEngine } from "@/lib/pdf-compressor";
import { safeApiError } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      return NextResponse.json({ error: "Editorial privileges required." }, { status: 403 });
    }

    const [
      logs,
      issuesTotal,
      articlesTotal,
      upstreamArticles,
      localArticles,
      authorsTotal,
      announcementsTotal,
      staticPagesTotal,
      sectionsTotal,
      pdfEngine,
    ] = await Promise.all([
      prisma.syncLog.findMany({ orderBy: [{ startedAt: "desc" }, { id: "desc" }], take: 30 }),
      prisma.issue.count(),
      prisma.article.count(),
      prisma.article.count({ where: { sourceOrigin: "UPSTREAM" } }),
      prisma.article.count({ where: { sourceOrigin: "LOCAL" } }),
      prisma.articleAuthor.count(),
      prisma.announcement.count(),
      prisma.staticPage.count(),
      prisma.section.count(),
      detectPdfCompressorEngine(),
    ]);

    return NextResponse.json({
      upstreamBaseUrl: getUpstreamBaseUrl(),
      counts: {
        issuesTotal,
        sectionsTotal,
        articlesTotal,
        upstreamArticles,
        localArticles,
        authorsTotal,
        announcementsTotal,
        staticPagesTotal,
      },
      storage: getStorageUsageStats(),
      pdfCompressor: {
        engine: pdfEngine.kind,
        detail: pdfEngine.detail,
      },
      logs,
    });
  } catch (err) {
    return safeApiError("api/sync/status GET", err, "Failed to read sync status.", 500);
  }
}
