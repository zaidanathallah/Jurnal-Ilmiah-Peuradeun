import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { inspectPdfBuffer, stampGalleyMetadata } from "@/lib/pdf-engine";
import { readStorageFile, saveStorageFile } from "@/lib/storage";
import { BASE_PATH } from "@/lib/ojs-constants";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  validateUploadedDocument,
  verifyCsrfOrigin,
} from "@/lib/security";
import { publishArticleSchema } from "@/lib/validators";
import { sendArticlePublishedEmail } from "@/lib/mailer";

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
    if (cl > 16 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Upload exceeds maximum allowed size (15 MB)." },
        { status: 413 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};
    let uploadedPdfBuffer: Buffer | null = null;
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
        const validated = await validateUploadedDocument(file, { allowedKinds: ["PDF"] });
        if (!validated.ok) {
          logSecurityEvent("INVALID_UPLOAD", {
            ip: getClientIp(req),
            userId: session.userId,
            fileName: file.name,
            reason: validated.error,
          });
          return NextResponse.json({ error: validated.error }, { status: validated.status });
        }
        uploadedPdfBuffer = validated.buffer;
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
    let sourceBuf: Buffer | null = uploadedPdfBuffer;
    let sourceName =
      uploadedFileName || existingPdfGalley?.fileName || existing.manuscriptName || `article-${articleId}.pdf`;

    if (!sourceBuf && existingPdfGalley?.filePath) {
      sourceBuf = readStorageFile(existingPdfGalley.filePath);
    }
    if (!sourceBuf && existing.manuscriptPath && existing.manuscriptPath.toLowerCase().endsWith(".pdf")) {
      sourceBuf = readStorageFile(existing.manuscriptPath);
    }

    let finalRelPath = existingPdfGalley?.filePath || null;
    let finalSize = existingPdfGalley?.fileSize || 0;
    let finalPageCount = existingPdfGalley?.pageCount || 0;
    let fullTextIndex = existing.fullTextIndex;
    let isStamped = existingPdfGalley?.isStamped || false;

    if (sourceBuf) {
      const authorsLine = existing.authors.map((a) => a.fullName).join(", ");
      const stamped = await stampGalleyMetadata(sourceBuf, {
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

      const inspected = await inspectPdfBuffer(stamped.pdfBytes);
      fullTextIndex = inspected.fullText ? inspected.fullText.slice(0, 120000) : existing.fullTextIndex;
      finalPageCount = stamped.pageCount;
      finalSize = stamped.pdfBytes.length;
      isStamped = addVisualStamp;
      const outName = `article-${articleId}-v${issue.volume}i${issue.number}.pdf`;
      finalRelPath = saveStorageFile("galleys", outName, stamped.pdfBytes);
      if (!sourceName.toLowerCase().endsWith(".pdf")) {
        sourceName = `${sourceName}.pdf`;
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
        authors: publishedArticle.authors,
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

    return NextResponse.json({ article: publishedArticle });
  } catch (err) {
    return safeApiError("api/articles/[id]/publish POST", err, "Failed to publish article.", 500);
  }
}
