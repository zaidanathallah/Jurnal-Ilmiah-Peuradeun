import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { inspectPdfBuffer } from "@/lib/pdf-engine";
import { saveStorageFile } from "@/lib/storage";
import { BASE_PATH } from "@/lib/ojs-constants";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const articleId = Number(id);
    if (Number.isNaN(articleId)) {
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
        reviews: {
          include: { reviewer: { select: { id: true, fullName: true, email: true } } },
          orderBy: { createdAt: "desc" },
        },
        logs: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!article) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    const isOwner = session && article.submitterId === session.userId;
    const isAssignedReviewer =
      session && article.reviews.some((r) => r.reviewerId === session.userId);
    if (article.status !== "PUBLISHED" && !editorial && !isOwner && !isAssignedReviewer) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    if (req.nextUrl.searchParams.get("trackView") === "1" && article.status === "PUBLISHED") {
      await prisma.article.update({
        where: { id: articleId },
        data: { abstractViews: { increment: 1 } },
      });
    }

    return NextResponse.json({ article });
  } catch (err) {
    console.error("[api/articles/[id] GET]", err);
    return NextResponse.json({ error: "Failed to load article." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { id } = await context.params;
    const articleId = Number(id);
    const existing = await prisma.article.findUnique({ where: { id: articleId } });
    if (!existing) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    const editorial = isEditorialRole(session.role);
    const isOwner = existing.submitterId === session.userId;
    if (!editorial && !isOwner) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const contentType = req.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};
    let uploadedGalleyPath: string | null = null;
    let uploadedGalleyName: string | null = null;
    let uploadedGalleySize = 0;
    let uploadedPageCount = 0;
    let extractedFullText: string | null = null;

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
        const buf = Buffer.from(await file.arrayBuffer());
        const targetSubdir = body.fileKind === "GALLEY" ? "galleys" : "manuscripts";
        const fileName = `article-${articleId}-${Date.now()}-${file.name}`;
        uploadedGalleyPath = saveStorageFile(targetSubdir, fileName, buf);
        uploadedGalleyName = file.name;
        uploadedGalleySize = buf.length;
        if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
          try {
            const inspected = await inspectPdfBuffer(buf);
            uploadedPageCount = inspected.pageCount;
            extractedFullText = inspected.fullText.slice(0, 120000);
          } catch {
            // ignore extraction fallback
          }
        }
      }
    } else {
      body = await req.json();
    }

    const updateData: Record<string, unknown> = {};
    if (body.title !== undefined) updateData.title = String(body.title).trim();
    if (body.subtitle !== undefined) updateData.subtitle = body.subtitle ? String(body.subtitle).trim() : null;
    if (body.abstract !== undefined) updateData.abstract = String(body.abstract).trim();
    if (body.section !== undefined) updateData.section = String(body.section).trim();
    if (body.keywords !== undefined) {
      updateData.keywords = Array.isArray(body.keywords)
        ? JSON.stringify(body.keywords)
        : String(body.keywords);
    }
    if (body.submissionStep !== undefined) updateData.submissionStep = Number(body.submissionStep);
    if (body.checklistAccepted !== undefined) updateData.checklistAccepted = Boolean(body.checklistAccepted);
    if (body.copyrightAccepted !== undefined) updateData.copyrightAccepted = Boolean(body.copyrightAccepted);
    if (body.commentsToEditor !== undefined) updateData.commentsToEditor = String(body.commentsToEditor);

    if (editorial) {
      if (body.status !== undefined) updateData.status = String(body.status);
      if (body.doi !== undefined) updateData.doi = body.doi ? String(body.doi).trim() : null;
      if (body.pages !== undefined) updateData.pages = body.pages ? String(body.pages).trim() : null;
      if (body.issueId !== undefined) updateData.issueId = body.issueId ? Number(body.issueId) : null;
      if (body.status === "COPYEDITING" && !existing.acceptedAt) {
        updateData.acceptedAt = new Date();
      }
    } else if (body.status === "SUBMITTED") {
      updateData.status = "SUBMITTED";
      updateData.receivedAt = existing.receivedAt || new Date();
    }

    if (uploadedGalleyPath && body.fileKind !== "GALLEY") {
      updateData.manuscriptPath = uploadedGalleyPath;
      updateData.manuscriptName = uploadedGalleyName;
    }
    if (extractedFullText) {
      updateData.fullTextIndex = extractedFullText;
    }

    if (Array.isArray(body.authors)) {
      await prisma.articleAuthor.deleteMany({ where: { articleId } });
      await prisma.articleAuthor.createMany({
        data: body.authors.map((a: Record<string, unknown>, idx: number) => ({
          articleId,
          order: idx + 1,
          fullName: String(a.fullName || "").trim(),
          email: a.email ? String(a.email).trim() : null,
          affiliation: a.affiliation ? String(a.affiliation).trim() : null,
          country: a.country ? String(a.country).trim() : "Indonesia",
          orcid: a.orcid ? String(a.orcid).trim() : null,
          isCorresponding: Boolean(a.isCorresponding ?? idx === 0),
          userGroup: "Author",
        })),
      });
    }

    if (typeof body.referencesText === "string" || Array.isArray(body.references)) {
      const rawRefs: string[] = Array.isArray(body.references)
        ? body.references.map(String)
        : String(body.referencesText)
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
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

    if (uploadedGalleyPath && body.fileKind === "GALLEY" && editorial) {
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
        action: String(body.logAction || `Updated submission (${updated.status})`),
        notes: body.logNotes ? String(body.logNotes) : undefined,
      },
    });

    if (updated.status === "PUBLISHED") {
      revalidatePath(BASE_PATH);
      revalidatePath(`${BASE_PATH}/article/view/${articleId}`);
      revalidatePath(`${BASE_PATH}/issue/current`);
    }

    return NextResponse.json({ article: updated });
  } catch (err) {
    console.error("[api/articles/[id] PATCH]", err);
    return NextResponse.json({ error: "Failed to update submission." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentSession();
    if (!session || !isEditorialRole(session.role)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    const { id } = await context.params;
    await prisma.article.delete({ where: { id: Number(id) } });
    revalidatePath(BASE_PATH);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/articles/[id] DELETE]", err);
    return NextResponse.json({ error: "Failed to delete article." }, { status: 500 });
  }
}
