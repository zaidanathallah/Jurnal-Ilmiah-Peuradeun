import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { inspectPdfBuffer, stampGalleyMetadata } from "@/lib/pdf-engine";
import { compressPdfFile, type PdfCompressionResult } from "@/lib/pdf-compressor";
import { getSafeStorageTargetPath, resolveStoragePath } from "@/lib/storage";
import { BASE_PATH } from "@/lib/ojs-constants";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  streamAndValidateUploadedDocument,
  verifyCsrfOrigin,
} from "@/lib/security";
import { publishArticleSchema } from "@/lib/validators";
import { buildArticleEmailTargets, sendArticlePublishedEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Editorial privileges required to publish." }, { status: 403 });
    }

    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "Invalid article ID." }, { status: 400 });
    }

    const existing = await prisma.article.findUnique({
      where: { id: articleId },
      include: {
        authors: { orderBy: { order: "asc" } },
        galleys: true,
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    const cl = Number(req.headers.get("content-length") || "0");
    if (cl > 11 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Upload exceeds maximum allowed size (10 MB)." },
        { status: 413 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};
    let uploadedTmpPath: string | null = null;
    let uploadedOriginalBytes = 0;
    let uploadedFileName: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      let formData: FormData;
      try {
        formData = await req.formData();
      } catch {
        return NextResponse.json({ error: "Invalid or oversized multipart upload." }, { status: 400 });
      }
      const rawJson = formData.get("payload");
      if (typeof rawJson === "string") {
        try {
          rawBody = JSON.parse(rawJson);
        } catch {
          return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
        }
      } else {
        for (const [k, v] of formData.entries()) {
          if (typeof v === "string") rawBody[k] = v;
        }
      }
      const file = formData.get("file");
      if (file instanceof File && file.size > 0) {
        const validated = await streamAndValidateUploadedDocument(file, { allowedKinds: ["PDF"] });
        if (!validated.ok) {
          logSecurityEvent("INVALID_UPLOAD", {
            ip: getClientIp(req),
            userId: session.userId,
            fileName: file.name,
            reason: validated.error,
          });
          return NextResponse.json({ error: validated.error }, { status: validated.status });
        }
        uploadedTmpPath = validated.tmpPath;
        uploadedOriginalBytes = validated.totalBytes;
        uploadedFileName = validated.safeFileName;
      }
    } else {
      try {
        rawBody = await req.json();
      } catch {
        return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
      }
    }

    const parsed = publishArticleSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid publish payload." },
        { status: 400 }
      );
    }

    const body = parsed.data;

    let issueId = body.issueId ?? existing.issueId;
    if (!issueId) {
      const currentIssue = await prisma.issue.findFirst({
        where: { isCurrent: true },
        orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
      });
      issueId = currentIssue?.id ?? null;
    }

    if (!issueId) {
      return NextResponse.json({ error: "Target issue is required to publish." }, { status: 400 });
    }

    const issue = await prisma.issue.findUnique({ where: { id: issueId } });
    if (!issue) {
      return NextResponse.json({ error: "Selected issue does not exist." }, { status: 404 });
    }

    const pages = (body.pages || existing.pages || "1-20").trim();
    const rawDoi = (
      body.doi ||
      body.doiSuffix ||
      existing.doi ||
      `10.26811/jip.v${issue.volume}i${issue.number}.${articleId}`
    ).trim();
    const doi = rawDoi.startsWith("10.")
      ? rawDoi
      : `10.26811/jip.v${issue.volume}i${issue.number}.${rawDoi.replace(/^\/+/, "")}`;

    const publishedDateParsed =
      parseSafeDate(body.publishedAt) || issue.publishedAt || new Date();
    const publishedDateStr = publishedDateParsed.toISOString().slice(0, 10);
    const addVisualStamp = body.addVisualStamp !== false && body.addVisualStamp !== "false";

    const existingPdfGalley = existing.galleys.find((g) => g.type === "PDF");
    let sourceAbsPath: string | null = uploadedTmpPath;
    let sourceOriginalBytes = uploadedOriginalBytes;
    let sourceName =
      uploadedFileName || existingPdfGalley?.fileName || existing.manuscriptName || `article-${articleId}.pdf`;

    if (!sourceAbsPath && existingPdfGalley?.filePath) {
      sourceAbsPath = resolveStoragePath(existingPdfGalley.filePath);
    }
    if (!sourceAbsPath && existing.manuscriptPath && existing.manuscriptPath.toLowerCase().endsWith(".pdf")) {
      sourceAbsPath = resolveStoragePath(existing.manuscriptPath);
    }

    let finalRelPath = existingPdfGalley?.filePath || null;
    let finalSize = existingPdfGalley?.fileSize || 0;
    let finalPageCount = existingPdfGalley?.pageCount || 0;
    let fullTextIndex = existing.fullTextIndex;
    let isStamped = existingPdfGalley?.isStamped || false;
    let pdfCompression: PdfCompressionResult | null = null;

    if (sourceAbsPath && fs.existsSync(sourceAbsPath)) {
      const tmpStampedPath = path.join(os.tmpdir(), `jip-stamped-${articleId}-${Date.now()}.pdf`);
      try {
        const srcBytes = await fs.promises.readFile(sourceAbsPath);
        if (!sourceOriginalBytes) sourceOriginalBytes = srcBytes.length;

        const authorsLine = existing.authors.map((a) => a.fullName).join(", ");
        const stamped = await stampGalleyMetadata(srcBytes, {
          articleId,
          volume: issue.volume,
          number: issue.number,
          year: issue.year,
          pages,
          doi,
          publishedDate: publishedDateStr,
          title: existing.title,
          authors: authorsLine,
          addVisualStamp,
        });

        await fs.promises.writeFile(tmpStampedPath, stamped.pdfBytes);
        const outTarget = getSafeStorageTargetPath("galleys", `article-${articleId}-v${issue.volume}i${issue.number}.pdf`);
        pdfCompression = await compressPdfFile(tmpStampedPath, outTarget.absPath);
        pdfCompression.originalBytes = sourceOriginalBytes;
        pdfCompression.savedBytes = Math.max(0, sourceOriginalBytes - pdfCompression.compressedBytes);

        const finalBytes = await fs.promises.readFile(outTarget.absPath);
        const inspected = await inspectPdfBuffer(finalBytes);
        fullTextIndex = inspected.fullText ? inspected.fullText.slice(0, 120000) : existing.fullTextIndex;
        finalPageCount = stamped.pageCount || inspected.pageCount;
        finalSize = pdfCompression.compressedBytes;
        isStamped = addVisualStamp;
        finalRelPath = outTarget.relPath;
        if (!sourceName.toLowerCase().endsWith(".pdf")) {
          sourceName = `${sourceName}.pdf`;
        }
      } finally {
        for (const p of [tmpStampedPath, uploadedTmpPath]) {
          if (p) {
            try {
              if (fs.existsSync(p)) fs.unlinkSync(p);
            } catch {
              // ignore
            }
          }
        }
      }
    } else if (uploadedTmpPath) {
      try {
        if (fs.existsSync(uploadedTmpPath)) fs.unlinkSync(uploadedTmpPath);
      } catch {
        // ignore
      }
    }

    if (!issue.isPublished) {
      await prisma.issue.update({
        where: { id: issue.id },
        data: { isPublished: true, publishedAt: issue.publishedAt || publishedDateParsed },
      });
    }

    if (existingPdfGalley) {
      await prisma.articleGalley.update({
        where: { id: existingPdfGalley.id },
        data: {
          label: body.galleyLabel || "FULL PDF",
          type: "PDF",
          filePath: finalRelPath,
          fileName: sourceName,
          fileSize: finalSize,
          pageCount: finalPageCount,
          isStamped,
        },
      });
    } else if (finalRelPath) {
      await prisma.articleGalley.create({
        data: {
          articleId,
          label: body.galleyLabel || "FULL PDF",
          type: "PDF",
          filePath: finalRelPath,
          fileName: sourceName,
          fileSize: finalSize,
          pageCount: finalPageCount,
          isStamped,
        },
      });
    }

    const publishedArticle = await prisma.article.update({
      where: { id: articleId },
      data: {
        issueId: issue.id,
        pages,
        doi,
        status: "PUBLISHED",
        publishedAt: publishedDateParsed,
        acceptedAt: existing.acceptedAt || publishedDateParsed,
        receivedAt: existing.receivedAt || existing.createdAt,
        fullTextIndex,
      },
      include: {
        issue: true,
        authors: { orderBy: { order: "asc" } },
        submitter: { select: { fullName: true, email: true } },
        galleys: true,
        references: { orderBy: { order: "asc" } },
      },
    });

    await prisma.editorialLog.create({
      data: {
        articleId,
        actorId: session.userId,
        actorName: session.fullName,
        stage: "PUBLISHED",
        action: `Published to Vol. ${issue.volume} No. ${issue.number} (${issue.year}), pp. ${pages}`,
        notes: `DOI: ${doi}${isStamped ? " (PDF metadata stamped)" : ""}`,
      },
    });

    logSecurityEvent("ARTICLE_PUBLISHED", {
      ip: getClientIp(req),
      actorId: session.userId,
      articleId,
      issueId: issue.id,
      doi,
    });

    const pdfGalleyRecord =
      publishedArticle.galleys.find((g) => g.type === "PDF") || publishedArticle.galleys[0];

    try {
      await sendArticlePublishedEmail({
        articleId: publishedArticle.id,
        title: publishedArticle.title,
        authors: buildArticleEmailTargets(publishedArticle),
        volume: issue.volume,
        number: issue.number,
        year: issue.year,
        pages: publishedArticle.pages,
        doi: publishedArticle.doi,
        galleyId: pdfGalleyRecord?.id ?? null,
      });
    } catch {
      // Logged internally
    }

    revalidatePath(BASE_PATH);
    revalidatePath(`${BASE_PATH}/issue/current`);
    revalidatePath(`${BASE_PATH}/issue/archive`);
    revalidatePath(`${BASE_PATH}/issue/view/${issue.id}`);
    revalidatePath(`${BASE_PATH}/article/view/${articleId}`);
    revalidatePath(`${BASE_PATH}/search`);
    revalidatePath(`${BASE_PATH}/search/authors`);
    revalidatePath(`${BASE_PATH}/statistics`);
    revalidatePath("/", "layout");

    return NextResponse.json({ article: publishedArticle, compression: pdfCompression });
  } catch (err) {
    return safeApiError("api/articles/[id]/publish POST", err, "Failed to publish article.", 500);
  }
}
