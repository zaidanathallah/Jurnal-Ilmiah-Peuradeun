import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import {
  enforcePdfCacheLruBudget,
  getPdfCacheMaxBytes,
  getSafeCacheTargetPath,
  nodeStreamToWebReadable,
  resolveStoragePath,
  touchStorageFile,
} from "@/lib/storage";
import { isPdfMagicBytes } from "@/lib/security";
import { formatDetailedNetworkError, resilientFetchStream } from "@/lib/resilient-fetch";

const MAX_STREAM_CACHE_BYTES = 25 * 1024 * 1024;
const NOINDEX_HEADER_VALUE = "noindex, nofollow, noarchive, nosnippet";

function getAllowedUpstreamHosts(): Set<string> {
  const hosts = new Set(["journal.scadindependent.org"]);
  const envUp = process.env.UPSTREAM_BASE_URL;
  if (envUp) {
    try {
      hosts.add(new URL(envUp).hostname.toLowerCase());
    } catch {
      // ignore invalid URL
    }
  }
  return hosts;
}

function validateUpstreamPdfUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.toLowerCase() === "www.journal.scadindependent.org") {
      parsed.hostname = "journal.scadindependent.org";
    }
    const host = parsed.hostname.toLowerCase();
    const isLocalMock = host === "localhost" || host === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(isLocalMock && parsed.protocol === "http:")) {
      return null;
    }
    if (!getAllowedUpstreamHosts().has(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildPdfResponseHeaders(opts: {
  inline: boolean;
  fileName: string;
  contentLength?: number;
  cacheState: "HIT_LOCAL" | "HIT_CACHE" | "STREAMED_CACHED" | "STREAMED_NO_CACHE";
}): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/pdf",
    "Content-Disposition": `${opts.inline ? "inline" : "attachment"}; filename="${opts.fileName}"`,
    "Cache-Control": "public, max-age=300",
    "X-Robots-Tag": NOINDEX_HEADER_VALUE,
    "X-PDF-Cache": opts.cacheState,
  };
  if (opts.contentLength && opts.contentLength > 0) {
    headers["Content-Length"] = String(opts.contentLength);
  }
  return headers;
}

async function incrementGalleyStats(galleyId: number, articleId: number, inline: boolean, status: string) {
  if (inline || status !== "PUBLISHED") return;
  try {
    await prisma.$transaction([
      prisma.articleGalley.update({
        where: { id: galleyId },
        data: { downloads: { increment: 1 } },
      }),
      prisma.article.update({
        where: { id: articleId },
        data: { pdfDownloads: { increment: 1 } },
      }),
    ]);
  } catch {
    // Non-fatal metric update
  }
}

/**
 * Streams an upstream PDF on demand directly to the browser while simultaneously
 * teeing chunks into storage/pdf-cache/ without loading the full PDF into RAM,
 * then enforces the 500 MB LRU cache ceiling.
 */
async function streamUpstreamPdfWithLruCache(opts: {
  upstreamUrl: string;
  galleyId: number;
  articleId: number;
  fileNameHint: string | null;
  inline: boolean;
  articleStatus: string;
}): Promise<NextResponse> {
  const safeUrl = validateUpstreamPdfUrl(opts.upstreamUrl);
  if (!safeUrl) {
    return NextResponse.json({ error: "Invalid upstream PDF source." }, { status: 404 });
  }

  let streamHandle: Awaited<ReturnType<typeof resilientFetchStream>>;
  try {
    streamHandle = await resilientFetchStream(safeUrl, {
      accept: "application/pdf",
      timeoutMs: 30_000,
      maxRetries: 3,
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Upstream PDF unavailable (${formatDetailedNetworkError(err, safeUrl)}).` },
      { status: 502 }
    );
  }

  const headerLen = streamHandle.contentLength;
  if (headerLen > MAX_STREAM_CACHE_BYTES) {
    await streamHandle.webStream.cancel().catch(() => {});
    return NextResponse.json({ error: "Upstream PDF exceeds maximum 25 MB limit." }, { status: 413 });
  }

  const reader = streamHandle.webStream.getReader();
  const firstRead = await reader.read();
  if (firstRead.done || !firstRead.value || firstRead.value.length === 0) {
    return NextResponse.json({ error: "Empty PDF stream from upstream." }, { status: 404 });
  }

  const firstChunk = Buffer.from(firstRead.value);
  if (!isPdfMagicBytes(firstChunk)) {
    reader.cancel().catch(() => {});
    return NextResponse.json({ error: "Upstream response is not a valid PDF document." }, { status: 502 });
  }

  const targetName =
    opts.fileNameHint || `jip-art-${opts.articleId}-gal-${opts.galleyId}.pdf`;
  const maxCacheBytes = getPdfCacheMaxBytes();
  const pureStreamOnly = maxCacheBytes === 0;
  const { absPath, relPath, safeName } = getSafeCacheTargetPath(targetName);
  const tmpAbs = path.join(
    path.dirname(absPath),
    `.tmp-${opts.galleyId}-${Date.now()}.pdf`
  );
  const fileWrite = pureStreamOnly ? null : fs.createWriteStream(tmpAbs);
  let aborted = false;
  let totalWritten = 0;

  const cleanupTmp = () => {
    aborted = true;
    try {
      fileWrite?.destroy();
    } catch {
      // ignore
    }
    try {
      if (!pureStreamOnly && fs.existsSync(tmpAbs)) fs.unlinkSync(tmpAbs);
    } catch {
      // ignore
    }
  };

  const webStream = new ReadableStream<Uint8Array>({
    start(controller) {
      totalWritten += firstChunk.length;
      fileWrite?.write(firstChunk);
      controller.enqueue(new Uint8Array(firstChunk));
    },
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          if (fileWrite) {
            fileWrite.end(() => {
              if (aborted) return;
              try {
                fs.renameSync(tmpAbs, absPath);
                const now = new Date();
                void (async () => {
                  try {
                    await prisma.articleGalley.update({
                      where: { id: opts.galleyId },
                      data: {
                        filePath: relPath,
                        fileName: safeName,
                        fileSize: totalWritten,
                        cachedAt: now,
                        lastAccessedAt: now,
                      },
                    });
                    const lru = enforcePdfCacheLruBudget();
                    if (lru.evictedRelPaths.length > 0) {
                      await prisma.articleGalley.updateMany({
                        where: { filePath: { in: lru.evictedRelPaths } },
                        data: { filePath: null },
                      });
                    }
                  } catch {
                    // Ignore metadata sync error
                  }
                })();
              } catch {
                cleanupTmp();
              }
            });
          }
          controller.close();
          return;
        }

        if (value && value.length > 0) {
          totalWritten += value.length;
          if (totalWritten > MAX_STREAM_CACHE_BYTES) {
            cleanupTmp();
            controller.error(new Error("PDF stream exceeded maximum size limit."));
            await reader.cancel().catch(() => {});
            return;
          }
          fileWrite?.write(Buffer.from(value));
          controller.enqueue(value);
        }
      } catch (err) {
        cleanupTmp();
        controller.error(err);
      }
    },
    cancel() {
      cleanupTmp();
      reader.cancel().catch(() => {});
    },
  });

  await incrementGalleyStats(opts.galleyId, opts.articleId, opts.inline, opts.articleStatus);

  return new NextResponse(webStream, {
    status: 200,
    headers: buildPdfResponseHeaders({
      inline: opts.inline,
      fileName: safeName,
      contentLength: headerLen > 0 ? headerLen : undefined,
      cacheState: pureStreamOnly ? "STREAMED_NO_CACHE" : "STREAMED_CACHED",
    }),
  });
}

export async function serveGalleyBinary(
  req: NextRequest,
  galleyRecord: {
    id: number;
    articleId: number;
    sourceOrigin?: string;
    filePath: string | null;
    fileName: string | null;
    upstreamPdfUrl?: string | null;
    sourcePdfUrl: string | null;
  },
  articleStatus: string
) {
  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const safeName = (
    galleyRecord.fileName || `jip-article-${galleyRecord.articleId}.pdf`
  ).replace(/[^a-zA-Z0-9._-]/g, "_");

  let resolvedAbs = galleyRecord.filePath ? resolveStoragePath(galleyRecord.filePath) : null;
  if (!resolvedAbs && safeName) {
    // Fallback check inside bounded storage/pdf-cache/
    resolvedAbs = resolveStoragePath(`storage/pdf-cache/${safeName}`);
  }

  if (resolvedAbs) {
    const stat = fs.statSync(resolvedAbs);
    const isCacheFile = resolvedAbs.replace(/\\/g, "/").includes("/storage/pdf-cache/");
    if (isCacheFile) {
      touchStorageFile(resolvedAbs);
      prisma.articleGalley
        .update({
          where: { id: galleyRecord.id },
          data: { lastAccessedAt: new Date() },
        })
        .catch(() => {});
    }

    await incrementGalleyStats(galleyRecord.id, galleyRecord.articleId, inline, articleStatus);

    const stream = nodeStreamToWebReadable(fs.createReadStream(resolvedAbs));
    return new NextResponse(stream, {
      status: 200,
      headers: buildPdfResponseHeaders({
        inline,
        fileName: safeName,
        contentLength: stat.size,
        cacheState: isCacheFile ? "HIT_CACHE" : "HIT_LOCAL",
      }),
    });
  }

  const remoteUrl = galleyRecord.upstreamPdfUrl || galleyRecord.sourcePdfUrl;
  if (remoteUrl) {
    return streamUpstreamPdfWithLruCache({
      upstreamUrl: remoteUrl,
      galleyId: galleyRecord.id,
      articleId: galleyRecord.articleId,
      fileNameHint: safeName,
      inline,
      articleStatus,
    });
  }

  return NextResponse.json(
    { error: "Galley file missing on disk and no upstream PDF URL recorded." },
    { status: 404 }
  );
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
    where: {
      OR: [{ id: articleId }, { sourceId: articleId }, { upstreamId: String(articleId) }],
    },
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
      return NextResponse.json(
        { error: session ? "Forbidden." : "Authentication required." },
        { status: session ? 403 : 401 }
      );
    }
  }

  const galley =
    article.galleys.find((g) => g.id === galleyId) ||
    article.galleys.find((g) => g.upstreamId === String(galleyId)) ||
    article.galleys[0];
  if (!galley) {
    return NextResponse.json({ error: "Galley not found." }, { status: 404 });
  }

  return serveGalleyBinary(req, galley, article.status);
}
