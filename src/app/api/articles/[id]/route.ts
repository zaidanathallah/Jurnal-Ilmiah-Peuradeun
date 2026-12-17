import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { processUploadedArticleDocument, type ProcessedArticleDocument } from "@/lib/upload-pipeline";
import { assertInsideDir, STORAGE_ROOT } from "@/lib/storage";
import { BASE_PATH } from "@/lib/ojs-constants";
import {
  getClientIp,
  logSecurityEvent,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { updateArticleSchema } from "@/lib/validators";
import {
  buildArticleEmailTargets,
  sendEditorialStageEmail,
  sendNewSubmissionEditorialAlert,
  sendSubmissionAcknowledgementEmail,
  type EditorialStageKey,
} from "@/lib/mailer";

const STAGE_EMAIL_STATUS_MAP: Record<string, EditorialStageKey> = {
  UNDER_REVIEW: "UNDER_REVIEW",
  REVISION_REQUIRED: "REVISION_REQUIRED",
  REVISIONS_REQUIRED: "REVISION_REQUIRED",
  ACCEPTED: "ACCEPTED",
  COPYEDITING: "COPYEDITING",
  PRODUCTION: "PRODUCTION",
  DECLINED: "DECLINED",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "Invalid article ID." }, { status: 400 });
    }

    const session = await getCurrentSession();
    const editorial = isEditorialRole(session?.role);

    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: {
        issue: true,
        authors: { orderBy: { order: "asc" } },
        references: { orderBy: { order: "asc" } },
        galleys: true,
        reviews: editorial
          ? {
              include: { reviewer: { select: { id: true, fullName: true, email: true } } },
              orderBy: { createdAt: "desc" },
            }
          : false,
        logs: editorial ? { orderBy: { createdAt: "desc" } } : false,
      },
    });

    if (!article) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    const isOwner = Boolean(session && article.submitterId === session.userId);
    let isAssignedReviewer = false;
    if (session && !editorial && !isOwner) {
      const revCheck = await prisma.reviewAssignment.findFirst({
        where: { articleId, reviewerId: session.userId },
        select: { id: true },
      });
      isAssignedReviewer = Boolean(revCheck);
    }

    if (article.status !== "PUBLISHED" && !editorial && !isOwner && !isAssignedReviewer) {
      return NextResponse.json({ error: session ? "Forbidden." : "Authentication required." }, { status: session ? 403 : 401 });
    }

    if (req.nextUrl.searchParams.get("trackView") === "1" && article.status === "PUBLISHED") {
      await prisma.article.update({
        where: { id: articleId },
        data: { abstractViews: { increment: 1 } },
      });
    }

    if (!editorial && !isOwner) {
      return NextResponse.json({
        article: {
          ...article,
          commentsToEditor: null,
          manuscriptPath: null,
          galleys: article.galleys.map((g) => ({ ...g, filePath: null })),
        },
      });
    }

    return NextResponse.json({ article });
  } catch (err) {
    return safeApiError("api/articles/[id] GET", err, "Failed to load article.", 500);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "Invalid article ID." }, { status: 400 });
    }

    const existing = await prisma.article.findUnique({ where: { id: articleId } });
    if (!existing) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    const editorial = isEditorialRole(session.role);
    const isOwner = existing.submitterId === session.userId;
    if (!editorial && !isOwner) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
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
    let uploadedFile: File | null = null;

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
        uploadedFile = file;
      }
    } else {
      try {
        rawBody = await req.json();
      } catch {
        return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
      }
    }

    const parsed = updateArticleSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid submission update data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.fileKind === "GALLEY" && !editorial) {
      return NextResponse.json({ error: "Editorial role required for galley upload." }, { status: 403 });
    }

    let uploadedGalleyPath: string | null = null;
    let uploadedGalleyName: string | null = null;
    let uploadedGalleySize = 0;
    let uploadedPageCount = 0;
    let extractedFullText: string | null = null;
    let compressionMeta: ProcessedArticleDocument | null = null;

    if (uploadedFile) {
      const isGalley = d.fileKind === "GALLEY";
      const processed = await processUploadedArticleDocument(uploadedFile, {
        allowedKinds: isGalley ? ["PDF"] : ["PDF", "DOCX"],
        destSubdir: isGalley ? "galleys" : "manuscripts",
        fileNamePrefix: `article-${articleId}-${Date.now()}`,
      });
      if (!processed.ok) {
        logSecurityEvent("INVALID_UPLOAD", {
          ip: getClientIp(req),
          userId: session.userId,
          fileName: uploadedFile.name,
          reason: processed.error,
        });
        return NextResponse.json({ error: processed.error }, { status: processed.status });
      }

      compressionMeta = processed.doc;
      uploadedGalleyPath = processed.doc.relPath;
      uploadedGalleyName = processed.doc.fileName;
      uploadedGalleySize = processed.doc.compressedBytes;
      uploadedPageCount = processed.doc.pageCount;
      extractedFullText = processed.doc.fullTextIndex;

      if (isGalley && processed.doc.kind === "PDF" && uploadedPageCount === 0) {
        return NextResponse.json({ error: "Corrupted or unreadable PDF galley." }, { status: 400 });
      }
    }

    const updateData: Record<string, unknown> = {};
    if (d.title !== undefined) updateData.title = d.title;
    if (d.subtitle !== undefined) updateData.subtitle = d.subtitle || null;
    if (d.abstract !== undefined) updateData.abstract = d.abstract;
    if (d.section !== undefined) updateData.section = d.section;
    if (d.keywords !== undefined) {
      updateData.keywords = Array.isArray(d.keywords) ? JSON.stringify(d.keywords) : d.keywords;
    }
    if (d.submissionStep !== undefined) updateData.submissionStep = d.submissionStep;
    if (d.checklistAccepted !== undefined) updateData.checklistAccepted = d.checklistAccepted;
    if (d.copyrightAccepted !== undefined) updateData.copyrightAccepted = d.copyrightAccepted;
    if (d.commentsToEditor !== undefined) updateData.commentsToEditor = d.commentsToEditor;

    if (editorial) {
      if (d.status !== undefined) updateData.status = d.status;
      if (d.doi !== undefined) updateData.doi = d.doi || null;
      if (d.pages !== undefined) updateData.pages = d.pages || null;
      if (d.issueId !== undefined) updateData.issueId = d.issueId || null;
      if (
        (d.status === "COPYEDITING" || d.status === "ACCEPTED") &&
        !existing.acceptedAt
      ) {
        updateData.acceptedAt = new Date();
      }
    } else if (d.status === "SUBMITTED") {
      updateData.status = "SUBMITTED";
      updateData.receivedAt = existing.receivedAt || new Date();
    }

    if (uploadedGalleyPath && d.fileKind !== "GALLEY") {
      updateData.manuscriptPath = uploadedGalleyPath;
      updateData.manuscriptName = uploadedGalleyName;
    }
    if (extractedFullText) {
      updateData.fullTextIndex = extractedFullText;
    }

    if (Array.isArray(d.authors)) {
      await prisma.articleAuthor.deleteMany({ where: { articleId } });
      await prisma.articleAuthor.createMany({
        data: d.authors.map((a, idx) => ({
          articleId,
          order: idx + 1,
          fullName: a.fullName,
          email: a.email || null,
          affiliation: a.affiliation || null,
          country: a.country || "Indonesia",
          orcid: a.orcid || null,
          isCorresponding: Boolean(a.isCorresponding ?? idx === 0),
          userGroup: "Author",
        })),
      });
    }

    if (d.referencesText !== undefined || Array.isArray(d.references)) {
      const rawRefs: string[] = Array.isArray(d.references)
        ? d.references
        : String(d.referencesText || "")
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 500);
      await prisma.citationReference.deleteMany({ where: { articleId } });
      if (rawRefs.length > 0) {
        await prisma.citationReference.createMany({
          data: rawRefs.map((raw, idx) => {
            const urlMatch = raw.match(/https?:\/\/(?:dx\.)?doi\.org\/[^\s]+/i);
            return {
              articleId,
              order: idx + 1,
              rawText: raw,
              doiUrl: urlMatch ? urlMatch[0] : null,
            };
          }),
        });
      }
    }

    if (uploadedGalleyPath && d.fileKind === "GALLEY" && editorial) {
      const existingPdfGalley = await prisma.articleGalley.findFirst({
        where: { articleId, type: "PDF" },
      });
      if (existingPdfGalley) {
        await prisma.articleGalley.update({
          where: { id: existingPdfGalley.id },
          data: {
            filePath: uploadedGalleyPath,
            fileName: uploadedGalleyName,
            fileSize: uploadedGalleySize,
            pageCount: uploadedPageCount,
          },
        });
      } else {
        await prisma.articleGalley.create({
          data: {
            articleId,
            label: "FULL PDF",
            type: "PDF",
            filePath: uploadedGalleyPath,
            fileName: uploadedGalleyName,
            fileSize: uploadedGalleySize,
            pageCount: uploadedPageCount,
          },
        });
      }
    }

    const updated = await prisma.article.update({
      where: { id: articleId },
      data: updateData,
      include: {
        authors: { orderBy: { order: "asc" } },
        submitter: { select: { fullName: true, email: true } },
        references: { orderBy: { order: "asc" } },
        galleys: true,
        issue: true,
      },
    });

    await prisma.editorialLog.create({
      data: {
        articleId,
        actorId: session.userId,
        actorName: session.fullName,
        stage: updated.status,
        action: d.logAction || `Updated submission (${updated.status})`,
        notes: d.logNotes || undefined,
      },
    });

    if (updated.status === "PUBLISHED") {
      revalidatePath(BASE_PATH);
      revalidatePath("/", "layout");
      revalidatePath(`${BASE_PATH}/article/view/${articleId}`);
      revalidatePath(`${BASE_PATH}/issue/current`);
    }

    const emailTargets = buildArticleEmailTargets(updated);
    let emailNotification: {
      status: "SENT" | "SIMULATED" | "FAILED";
      recipients: string[];
      messageId: string | null;
      response: string | null;
      errorMessage: string | null;
    } | null = null;

    try {
      if (existing.status === "DRAFT" && updated.status === "SUBMITTED") {
        const [ackRes] = await Promise.all([
          sendSubmissionAcknowledgementEmail({
            articleId: updated.id,
            title: updated.title,
            authors: emailTargets,
          }),
          sendNewSubmissionEditorialAlert({
            articleId: updated.id,
            title: updated.title,
            authors: emailTargets,
            abstract: updated.abstract,
          }),
        ]);
        emailNotification = {
          status: ackRes.status,
          recipients: ackRes.recipients,
          messageId: ackRes.messageId,
          response: ackRes.response,
          errorMessage: ackRes.errorMessage,
        };
      } else if (
        editorial &&
        d.status &&
        STAGE_EMAIL_STATUS_MAP[d.status] &&
        (d.status !== existing.status || Boolean(d.logAction?.startsWith("Moved submission to ")))
      ) {
        const stageRes = await sendEditorialStageEmail({
          articleId: updated.id,
          title: updated.title,
          stage: STAGE_EMAIL_STATUS_MAP[d.status],
          authors: emailTargets,
          notes: d.logNotes || null,
        });
        emailNotification = {
          status: stageRes.status,
          recipients: stageRes.recipients,
          messageId: stageRes.messageId,
          response: stageRes.response,
          errorMessage: stageRes.errorMessage,
        };
      }
    } catch (err) {
      emailNotification = {
        status: "FAILED",
        recipients: [],
        messageId: null,
        response: null,
        errorMessage: err instanceof Error ? err.message : "Mailer dispatch error",
      };
    }

    revalidatePath("/", "layout");

    return NextResponse.json({
      article: updated,
      emailNotification,
      compression: compressionMeta
        ? {
            originalBytes: compressionMeta.originalBytes,
            compressedBytes: compressionMeta.compressedBytes,
            savingsPct: compressionMeta.savingsPct,
            summary: compressionMeta.compressionSummary,
            pdfDetails: compressionMeta.pdfDetails,
          }
        : null,
    });
  } catch (err) {
    return safeApiError("api/articles/[id] PATCH", err, "Failed to update submission.", 500);
  }
}

export async function DELETE(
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

    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "Invalid article ID." }, { status: 400 });
    }

    const existing = await prisma.article.findUnique({
      where: { id: articleId },
      include: {
        galleys: { select: { id: true, filePath: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    const isAdminOrChief = session.role === "ADMIN" || session.role === "EDITOR_IN_CHIEF";
    const isAuthorDraftOwner =
      session.role === "AUTHOR" &&
      existing.submitterId === session.userId &&
      existing.status === "DRAFT";

    if (!isAdminOrChief && !isAuthorDraftOwner) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json(
        {
          error:
            "Only ADMIN or EDITOR_IN_CHIEF may delete queued or published submissions.",
        },
        { status: 403 }
      );
    }

    // Collect deduplicated storage file paths attached to this submission before DB deletion
    const candidateRelPaths = new Set<string>();
    if (existing.manuscriptPath) candidateRelPaths.add(existing.manuscriptPath);
    for (const g of existing.galleys) {
      if (g.filePath) candidateRelPaths.add(g.filePath);
    }

    // Preserve EmailLog audit rows by setting articleId=null inside transaction,
    // and remove all child rows cleanly before deleting Article.
    await prisma.$transaction(async (tx) => {
      await tx.emailLog.updateMany({
        where: { articleId },
        data: { articleId: null },
      });
      await tx.editorialLog.deleteMany({ where: { articleId } });
      await tx.reviewAssignment.deleteMany({ where: { articleId } });
      await tx.articleGalley.deleteMany({ where: { articleId } });
      await tx.citationReference.deleteMany({ where: { articleId } });
      await tx.articleAuthor.deleteMany({ where: { articleId } });
      await tx.article.delete({ where: { id: articleId } });
    });

    // Safely unlink unreferenced physical files strictly inside STORAGE_ROOT
    const filesRemoved: string[] = [];
    const filesMissing: string[] = [];
    const filesSkipped: string[] = [];

    for (const rawRelPath of candidateRelPaths) {
      const normalizedRel = rawRelPath.replace(/^\/+/, "").trim();
      if (!normalizedRel || normalizedRel.includes("\0") || normalizedRel.includes("..")) {
        filesSkipped.push(rawRelPath);
        continue;
      }

      // Skip unlinking if another article or galley still references the same path
      const [otherManuscriptCount, otherGalleyCount] = await Promise.all([
        prisma.article.count({ where: { manuscriptPath: rawRelPath } }),
        prisma.articleGalley.count({ where: { filePath: rawRelPath } }),
      ]);
      if (otherManuscriptCount > 0 || otherGalleyCount > 0) {
        filesSkipped.push(`${rawRelPath} (shared reference)`);
        continue;
      }

      try {
        const candidateAbs = path.resolve(process.cwd(), normalizedRel);
        const safeAbs = assertInsideDir(STORAGE_ROOT, candidateAbs);
        await fs.promises.unlink(safeAbs);
        filesRemoved.push(normalizedRel);
      } catch (err) {
        const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
        if (code === "ENOENT") {
          filesMissing.push(normalizedRel);
        } else {
          filesSkipped.push(normalizedRel);
        }
      }
    }

    logSecurityEvent("ADMIN_ARTICLE_DELETED", {
      ip: getClientIp(req),
      actorId: session.userId,
      role: session.role,
      articleId,
      sourceOrigin: existing.sourceOrigin,
      filesRemovedCount: filesRemoved.length,
    });

    revalidatePath(BASE_PATH);
    revalidatePath(`${BASE_PATH}/issue/current`);
    revalidatePath(`${BASE_PATH}/issue/archive`);
    revalidatePath(`${BASE_PATH}/search`);
    revalidatePath("/", "layout");

    return NextResponse.json({
      ok: true,
      deletedArticleId: articleId,
      title: existing.title,
      sourceOrigin: existing.sourceOrigin,
      filesRemoved,
      filesMissing,
      filesSkipped,
    });
  } catch (err) {
    return safeApiError("api/articles/[id] DELETE", err, "Failed to delete article.", 500);
  }
}
