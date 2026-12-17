import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { getDashboardSubmissionsQueue } from "@/lib/queries";
import { processUploadedArticleDocument, type ProcessedArticleDocument } from "@/lib/upload-pipeline";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { createArticleSchema } from "@/lib/validators";
import {
  buildArticleEmailTargets,
  sendNewSubmissionEditorialAlert,
  sendSubmissionAcknowledgementEmail,
} from "@/lib/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = (sp.get("q") || "").trim().slice(0, 200);
    const author = (sp.get("author") || "").trim().slice(0, 150);
    const status = (sp.get("status") || "").trim();
    const issueId = sp.get("issueId") ? Number(sp.get("issueId")) : undefined;
    const mine = sp.get("mine") === "1";
    const queue = sp.get("queue") === "1";
    const dateFrom = parseSafeDate(sp.get("dateFrom"));
    const dateTo = parseSafeDate(sp.get("dateTo"));

    const session = await getCurrentSession();
    const editorial = isEditorialRole(session?.role);

    if (queue) {
      if (!session) {
        return NextResponse.json({ error: "Authentication required." }, { status: 401 });
      }
      const queueArticles = await getDashboardSubmissionsQueue({
        editorial,
        userId: session.userId,
      });
      return NextResponse.json({ articles: queueArticles });
    }

    if (editorial && !q && !author && !status && !issueId && !mine && session) {
      const queueArticles = await getDashboardSubmissionsQueue({
        editorial: true,
        userId: session.userId,
      });
      return NextResponse.json({ articles: queueArticles });
    }

    const where: Record<string, unknown> = {};

    if (mine && session) {
      where.submitterId = session.userId;
    } else if (status && editorial) {
      if (status !== "ALL") where.status = status;
    } else if (!editorial) {
      where.status = "PUBLISHED";
    }

    if (issueId !== undefined && Number.isInteger(issueId) && issueId > 0) {
      where.issueId = issueId;
    }

    if (dateFrom || dateTo) {
      const dateCond: Record<string, Date> = {};
      if (dateFrom) dateCond.gte = dateFrom;
      if (dateTo) dateCond.lte = dateTo;
      where.publishedAt = dateCond;
    }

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

    const articles = await prisma.article.findMany({
      where,
      select: {
        id: true,
        issueId: true,
        submitterId: true,
        section: true,
        title: true,
        subtitle: true,
        abstract: true,
        keywords: true,
        doi: true,
        pages: true,
        status: true,
        receivedAt: true,
        acceptedAt: true,
        publishedAt: true,
        commentsToEditor: true,
        manuscriptPath: true,
        manuscriptName: true,
        abstractViews: true,
        pdfDownloads: true,
        createdAt: true,
        updatedAt: true,
        authors: { orderBy: { order: "asc" } },
        galleys: true,
        issue: true,
        reviews: editorial
          ? { include: { reviewer: { select: { id: true, fullName: true, email: true } } } }
          : false,
      },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: 120,
    });

    const sanitized = articles.map((a) => {
      if (editorial || (session && a.submitterId === session.userId)) return a;
      return {
        ...a,
        commentsToEditor: null,
        manuscriptPath: null,
        galleys: a.galleys.map((g) => ({
          ...g,
          filePath: null,
        })),
      };
    });

    return NextResponse.json({ articles: sanitized });
  } catch (err) {
    return safeApiError("api/articles GET", err, "Failed to fetch articles.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const session = await getCurrentSession();
    if (!session) {
      logSecurityEvent("UNAUTHORIZED_ACCESS", {
        ip: getClientIp(req),
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Authentication required to submit." }, { status: 401 });
    }

    const cl = Number(req.headers.get("content-length") || "0");
    if (cl > 11 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Upload exceeds maximum allowed size (10 MB)." },
        { status: 413 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let rawPayload: Record<string, unknown> = {};
    let manuscriptPath: string | null = null;
    let manuscriptName: string | null = null;
    let fullTextIndex: string | null = null;
    let compressionMeta: ProcessedArticleDocument | null = null;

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
          rawPayload = JSON.parse(rawJson);
        } catch {
          return NextResponse.json({ error: "Malformed submission JSON payload." }, { status: 400 });
        }
      } else {
        for (const [k, v] of formData.entries()) {
          if (typeof v === "string") rawPayload[k] = v;
        }
      }
      const file = formData.get("file");
      if (file instanceof File && file.size > 0) {
        const processed = await processUploadedArticleDocument(file, {
          allowedKinds: ["PDF", "DOCX"],
          destSubdir: "manuscripts",
          fileNamePrefix: String(Date.now()),
        });
        if (!processed.ok) {
          logSecurityEvent("INVALID_UPLOAD", {
            ip: getClientIp(req),
            userId: session.userId,
            fileName: file.name,
            reason: processed.error,
          });
          return NextResponse.json({ error: processed.error }, { status: processed.status });
        }

        compressionMeta = processed.doc;
        manuscriptName = processed.doc.fileName;
        manuscriptPath = processed.doc.relPath;
        fullTextIndex = processed.doc.fullTextIndex;
      }
    } else {
      try {
        rawPayload = await req.json();
      } catch {
        return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
      }
    }

    const parsed = createArticleSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid article submission data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const keywords = Array.isArray(d.keywords) ? JSON.stringify(d.keywords) : d.keywords;
    const status = d.submitNow === true || d.status === "SUBMITTED" ? "SUBMITTED" : "DRAFT";
    const submissionStep = d.submissionStep || (status === "SUBMITTED" ? 5 : 1);

    const authors =
      d.authors && d.authors.length > 0
        ? d.authors.map((a, idx) => ({
            order: idx + 1,
            fullName: a.fullName,
            email: a.email || null,
            affiliation: a.affiliation || null,
            country: a.country || "Indonesia",
            orcid: a.orcid || null,
            isCorresponding: Boolean(a.isCorresponding ?? idx === 0),
            userGroup: "Author",
          }))
        : [
            {
              order: 1,
              fullName: session.fullName,
              email: session.email,
              affiliation: "",
              country: "Indonesia",
              isCorresponding: true,
              userGroup: "Author",
            },
          ];

    const rawRefs: string[] = Array.isArray(d.references)
      ? d.references
      : typeof d.referencesText === "string"
        ? d.referencesText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 500)
        : [];

    const article = await prisma.article.create({
      data: {
        submitterId: session.userId,
        section: d.section,
        title: d.title,
        subtitle: d.subtitle || null,
        abstract: d.abstract,
        keywords,
        status,
        submissionStep,
        checklistAccepted: Boolean(d.checklistAccepted),
        copyrightAccepted: Boolean(d.copyrightAccepted),
        commentsToEditor: d.commentsToEditor || null,
        manuscriptPath,
        manuscriptName,
        fullTextIndex,
        receivedAt: status === "SUBMITTED" ? new Date() : null,
        authors: { create: authors },
        references: {
          create: rawRefs.map((raw, idx) => {
            const urlMatch = raw.match(/https?:\/\/(?:dx\.)?doi\.org\/[^\s]+/i);
            return {
              order: idx + 1,
              rawText: raw,
              doiUrl: urlMatch ? urlMatch[0] : null,
            };
          }),
        },
        logs: {
          create: {
            actorId: session.userId,
            actorName: session.fullName,
            stage: status,
            action: status === "SUBMITTED" ? "Submitted manuscript" : "Saved submission draft",
            notes: manuscriptName ? `Uploaded manuscript: ${manuscriptName}` : undefined,
          },
        },
      },
      include: {
        authors: { orderBy: { order: "asc" } },
        submitter: { select: { fullName: true, email: true } },
        references: { orderBy: { order: "asc" } },
        galleys: true,
      },
    });

    if (article.status === "SUBMITTED") {
      const emailTargets = buildArticleEmailTargets(article);
      try {
        await Promise.all([
          sendSubmissionAcknowledgementEmail({
            articleId: article.id,
            title: article.title,
            authors: emailTargets,
          }),
          sendNewSubmissionEditorialAlert({
            articleId: article.id,
            title: article.title,
            authors: emailTargets,
            abstract: article.abstract,
          }),
        ]);
      } catch {
        // Mailer already logs safely; do not fail submission creation
      }
    }

    revalidatePath("/", "layout");

    return NextResponse.json(
      {
        article,
        compression: compressionMeta
          ? {
              originalBytes: compressionMeta.originalBytes,
              compressedBytes: compressionMeta.compressedBytes,
              savingsPct: compressionMeta.savingsPct,
              summary: compressionMeta.compressionSummary,
              pdfDetails: compressionMeta.pdfDetails,
            }
          : null,
      },
      { status: 201 }
    );
  } catch (err) {
    return safeApiError("api/articles POST", err, "Failed to save submission.", 500);
  }
}
