import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { inspectPdfBuffer, stampGalleyMetadata } from "@/lib/pdf-engine";
import { readStorageFile, saveStorageFile } from "@/lib/storage";
import { BASE_PATH } from "@/lib/ojs-constants";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentSession();
    if (!session || !isEditorialRole(session.role)) {
      return NextResponse.json({ error: "Editorial privileges required to publish." }, { status: 403 });
    }

    const { id } = await context.params;
    const articleId = Number(id);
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

    const contentType = req.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};
    let uploadedPdfBuffer: Buffer | null = null;
    let uploadedFileName: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawJson = formData.get("payload");
      if (typeof rawJson === "string") {
        body = JSON.parse(rawJson);
      } else {
        for (const [k, v] of formData.entries()) {
          if (typeof v === "string") body[k] = v;
        }
      }
      const file = formData.get("file");
      if (file instanceof File && file.size > 0) {
        uploadedPdfBuffer = Buffer.from(await file.arrayBuffer());
        uploadedFileName = file.name;
      }
    } else {
      body = await req.json();
    }

    let issueId = body.issueId ? Number(body.issueId) : existing.issueId;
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

    const pages = String(body.pages || existing.pages || "1-20").trim();
    const rawDoi = String(
      body.doi ||
        body.doiSuffix ||
        existing.doi ||
        `10.26811/jip.v${issue.volume}i${issue.number}.${articleId}`
    ).trim();
    const doi = rawDoi.startsWith("10.")
      ? rawDoi
      : `10.26811/jip.v${issue.volume}i${issue.number}.${rawDoi.replace(/^\/+/, "")}`;

    const publishedDateStr = String(
      body.publishedAt ||
        (issue.publishedAt ? issue.publishedAt.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10))
    );
    const publishedAt = new Date(publishedDateStr);
    const addVisualStamp = body.addVisualStamp !== false && body.addVisualStamp !== "false";

    // Resolve source PDF buffer (new galley upload -> existing galley -> manuscript upload)
    const existingPdfGalley = existing.galleys.find((g) => g.type === "PDF");
    let sourceBuf: Buffer | null = uploadedPdfBuffer;
    let sourceName = uploadedFileName || existingPdfGalley?.fileName || existing.manuscriptName || `article-${articleId}.pdf`;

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

    // Ensure issue is published
    if (!issue.isPublished) {
      await prisma.issue.update({
        where: { id: issue.id },
        data: { isPublished: true, publishedAt: issue.publishedAt || publishedAt },
      });
    }

    // Upsert ABSTRACT galley and FULL PDF galley
    const existingAbstractGalley = existing.galleys.find((g) => g.type === "ABSTRACT");
    if (!existingAbstractGalley) {
      await prisma.articleGalley.create({
        data: {
          articleId,
          label: "ABSTRACT",
          type: "ABSTRACT",
        },
      });
    }

    if (existingPdfGalley) {
      await prisma.articleGalley.update({
        where: { id: existingPdfGalley.id },
        data: {
          label: "FULL PDF",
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
          label: "FULL PDF",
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
        publishedAt,
        acceptedAt: existing.acceptedAt || publishedAt,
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

    // Global auto-propagation across all OJS views & feeds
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
    console.error("[api/articles/[id]/publish POST]", err);
    return NextResponse.json({ error: "Failed to publish article." }, { status: 500 });
  }
}
