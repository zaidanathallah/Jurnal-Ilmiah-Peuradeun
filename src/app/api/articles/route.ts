import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { inspectPdfBuffer } from "@/lib/pdf-engine";
import { saveStorageFile } from "@/lib/storage";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = (sp.get("q") || "").trim();
    const author = (sp.get("author") || "").trim();
    const status = (sp.get("status") || "").trim();
    const issueId = sp.get("issueId") ? Number(sp.get("issueId")) : undefined;
    const mine = sp.get("mine") === "1";
    const dateFrom = sp.get("dateFrom");
    const dateTo = sp.get("dateTo");

    const session = await getCurrentSession();
    const editorial = isEditorialRole(session?.role);

    const where: Record<string, unknown> = {};

    if (mine && session) {
      where.submitterId = session.userId;
    } else if (status && editorial) {
      if (status !== "ALL") where.status = status;
    } else if (!editorial) {
      where.status = "PUBLISHED";
    }

    if (issueId && !Number.isNaN(issueId)) {
      where.issueId = issueId;
    }

    if (dateFrom || dateTo) {
      const dateCond: Record<string, Date> = {};
      if (dateFrom) dateCond.gte = new Date(dateFrom);
      if (dateTo) dateCond.lte = new Date(dateTo);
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
      include: {
        authors: { orderBy: { order: "asc" } },
        galleys: true,
        issue: true,
        reviews: editorial
          ? { include: { reviewer: { select: { id: true, fullName: true, email: true } } } }
          : false,
      },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    });

    return NextResponse.json({ articles });
  } catch (err) {
    console.error("[api/articles GET]", err);
    return NextResponse.json({ error: "Failed to fetch articles." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required to submit." }, { status: 401 });
    }

    const contentType = req.headers.get("content-type") || "";
    let payload: Record<string, unknown> = {};
    let manuscriptPath: string | null = null;
    let manuscriptName: string | null = null;
    let fullTextIndex: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawJson = formData.get("payload");
      if (typeof rawJson === "string") {
        payload = JSON.parse(rawJson);
      } else {
        for (const [k, v] of formData.entries()) {
          if (typeof v === "string") payload[k] = v;
        }
      }
      const file = formData.get("file");
      if (file instanceof File && file.size > 0) {
        const buf = Buffer.from(await file.arrayBuffer());
        manuscriptName = file.name;
        const stamp = Date.now();
        manuscriptPath = saveStorageFile("manuscripts", `${stamp}-${file.name}`, buf);
        if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
          try {
            const inspected = await inspectPdfBuffer(buf);
            fullTextIndex = inspected.fullText.slice(0, 120000);
          } catch {
            // Non-fatal if draft PDF has unusual stream
          }
        }
      }
    } else {
      payload = await req.json();
    }

    const title = String(payload.title || "Untitled Submission").trim();
    const subtitle = payload.subtitle ? String(payload.subtitle).trim() : null;
    const abstract = String(payload.abstract || "").trim();
    const section = String(payload.section || "Articles").trim();
    const keywords = Array.isArray(payload.keywords)
      ? JSON.stringify(payload.keywords)
      : String(payload.keywords || "");
    const status =
      payload.submitNow === true || payload.status === "SUBMITTED" ? "SUBMITTED" : "DRAFT";
    const submissionStep = Number(payload.submissionStep || (status === "SUBMITTED" ? 5 : 1));
    const checklistAccepted = Boolean(payload.checklistAccepted);
    const copyrightAccepted = Boolean(payload.copyrightAccepted);
    const commentsToEditor = payload.commentsToEditor ? String(payload.commentsToEditor) : null;

    const rawAuthors = Array.isArray(payload.authors) ? payload.authors : [];
    const authors =
      rawAuthors.length > 0
        ? rawAuthors.map((a: Record<string, unknown>, idx: number) => ({
            order: idx + 1,
            fullName: String(a.fullName || session.fullName).trim(),
            email: a.email ? String(a.email).trim() : null,
            affiliation: a.affiliation ? String(a.affiliation).trim() : null,
            country: a.country ? String(a.country).trim() : "Indonesia",
            orcid: a.orcid ? String(a.orcid).trim() : null,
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

    const rawRefs: string[] = Array.isArray(payload.references)
      ? payload.references.map(String)
      : typeof payload.referencesText === "string"
        ? payload.referencesText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
        : [];

    const article = await prisma.article.create({
      data: {
        submitterId: session.userId,
        section,
        title,
        subtitle,
        abstract,
        keywords,
        status,
        submissionStep,
        checklistAccepted,
        copyrightAccepted,
        commentsToEditor,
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
            stage: status === "SUBMITTED" ? "SUBMISSION" : "DRAFT",
            action: status === "SUBMITTED" ? "Submitted new manuscript" : "Saved submission draft",
            notes: manuscriptName ? `Uploaded manuscript: ${manuscriptName}` : undefined,
          },
        },
      },
      include: {
        authors: { orderBy: { order: "asc" } },
        references: { orderBy: { order: "asc" } },
        galleys: true,
      },
    });

    return NextResponse.json({ article }, { status: 201 });
  } catch (err) {
    console.error("[api/articles POST]", err);
    return NextResponse.json({ error: "Failed to save submission." }, { status: 500 });
  }
}
