import { NextRequest, NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { readStorageFile, saveStorageFile } from "@/lib/storage";
import { isPdfMagicBytes } from "@/lib/security";

const ALLOWED_SOURCE_PDF_HOSTS = new Set([
  "www.journal.scadindependent.org",
  "journal.scadindependent.org",
]);

function validateSourcePdfUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_SOURCE_PDF_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function fetchAndCacheSourcePdf(galley: {
  id: number;
  articleId: number;
  sourcePdfUrl: string | null;
}): Promise<Buffer | null> {
  if (!galley.sourcePdfUrl) return null;
  const safeUrl = validateSourcePdfUrl(galley.sourcePdfUrl);
  if (!safeUrl) return null;

  try {
    const res = await fetch(safeUrl, {
      headers: { Accept: "application/pdf" },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!isPdfMagicBytes(buf) || buf.length > 25 * 1024 * 1024) {
      return null;
    }

    let pageCount = 0;
    try {
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      pageCount = doc.getPageCount();
    } catch {
      // Keep pageCount=0 if encrypted/unusual stream
    }

    const fileName = `jip-art-${galley.articleId}-gal-${galley.id}.pdf`;
    const filePath = saveStorageFile("galleys", fileName, buf);

    await prisma.articleGalley.update({
      where: { id: galley.id },
      data: {
        filePath,
        fileName,
        fileSize: buf.length,
        pageCount: pageCount || undefined,
      },
    });

    return buf;
  } catch {
    return null;
  }
}

export async function serveGalleyBinary(
  req: NextRequest,
  galleyRecord: {
    id: number;
    articleId: number;
    filePath: string | null;
    fileName: string | null;
    sourcePdfUrl: string | null;
  },
  articleStatus: string
) {
  let fileBuf = galleyRecord.filePath ? readStorageFile(galleyRecord.filePath) : null;
  if (!fileBuf && galleyRecord.sourcePdfUrl) {
    fileBuf = await fetchAndCacheSourcePdf(galleyRecord);
  }

  if (!fileBuf) {
    return NextResponse.json({ error: "Galley file missing on disk and source unavailable." }, { status: 404 });
  }

  const inline = req.nextUrl.searchParams.get("inline") === "1";
  if (!inline && articleStatus === "PUBLISHED") {
    await prisma.$transaction([
      prisma.articleGalley.update({
        where: { id: galleyRecord.id },
        data: { downloads: { increment: 1 } },
      }),
      prisma.article.update({
        where: { id: galleyRecord.articleId },
        data: { pdfDownloads: { increment: 1 } },
      }),
    ]);
  }

  const safeName = (
    galleyRecord.fileName || `jip-article-${galleyRecord.articleId}.pdf`
  ).replace(/[^a-zA-Z0-9._-]/g, "_");

  return new NextResponse(new Uint8Array(fileBuf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
      "Content-Length": String(fileBuf.length),
      "Cache-Control": "public, max-age=300",
    },
  });
}

export async function handleGalleyDownload(
  req: NextRequest,
  articleIdRaw: string,
  galleyIdRaw: string
) {
  const articleId = Number(articleIdRaw);
  const galleyId = Number(galleyIdRaw);
  if (!Number.isInteger(articleId) || !Number.isInteger(galleyId) || articleId <= 0 || galleyId <= 0) {
    return NextResponse.json({ error: "Invalid identifier." }, { status: 400 });
  }

  const article = await prisma.article.findFirst({
    where: { OR: [{ id: articleId }, { sourceId: articleId }] },
    include: { galleys: true },
  });

  if (!article) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }

  if (article.status !== "PUBLISHED") {
    const session = await getCurrentSession();
    const allowed =
      session && (isEditorialRole(session.role) || article.submitterId === session.userId);
    if (!allowed) {
      return NextResponse.json({ error: session ? "Forbidden." : "Authentication required." }, { status: session ? 403 : 401 });
    }
  }

  const galley =
    article.galleys.find((g) => g.id === galleyId) ||
    article.galleys.find((g) => g.type === "PDF");

  if (!galley || (!galley.filePath && !galley.sourcePdfUrl)) {
    return NextResponse.json({ error: "PDF galley file not found." }, { status: 404 });
  }

  return serveGalleyBinary(req, galley, article.status);
}
