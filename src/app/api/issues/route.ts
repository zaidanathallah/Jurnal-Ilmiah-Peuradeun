import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole, isManagerRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import { processUploadedImageFile, type ProcessedUploadedImage } from "@/lib/upload-pipeline";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { createIssueSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const session = await getCurrentSession();
    const editorial = isEditorialRole(session?.role);

    const issues = await prisma.issue.findMany({
      where: editorial ? undefined : { isPublished: true },
      include: {
        _count: { select: { articles: { where: { status: "PUBLISHED" } } } },
      },
      orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
    });
    return NextResponse.json({ issues });
  } catch (err) {
    return safeApiError("api/issues GET", err, "Failed to load issues.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isManagerRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }

    const contentType = req.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};
    let uploadedCover: ProcessedUploadedImage | null = null;

    if (contentType.includes("multipart/form-data")) {
      const cl = Number(req.headers.get("content-length") || "0");
      if (cl > 11 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Upload exceeds maximum allowed size (10 MB)." },
          { status: 413 }
        );
      }
      let formData: FormData;
      try {
        formData = await req.formData();
      } catch {
        return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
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

      const coverFile = formData.get("cover") || formData.get("file");
      if (coverFile instanceof File && coverFile.size > 0) {
        const imgRes = await processUploadedImageFile(coverFile, {
          kind: "cover",
          fileNamePrefix: "issue-cover",
        });
        if (!imgRes.ok) {
          return NextResponse.json({ error: imgRes.error }, { status: imgRes.status });
        }
        uploadedCover = imgRes.image;
      }
    } else {
      try {
        rawBody = await req.json();
      } catch {
        return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
      }
    }

    const parsed = createIssueSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid issue fields." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const title =
      d.title?.trim() || `Vol. ${d.volume} No. ${d.number} (${d.year}): Jurnal Ilmiah Peuradeun`;
    const isCurrent = d.isCurrent === true || d.isCurrent === "true";
    const isPublished = d.isPublished !== false && d.isPublished !== "false";
    const publishedAt = parseSafeDate(d.publishedAt) || new Date();

    if (isCurrent) {
      await prisma.issue.updateMany({ data: { isCurrent: false } });
    }

    const issue = await prisma.issue.create({
      data: {
        volume: d.volume,
        number: d.number,
        year: d.year,
        title,
        description: d.description?.trim() || null,
        coverImage: uploadedCover?.publicUrl || d.coverImage || "/uploads/synced/theme/journal-cover.webp",
        isCurrent,
        isPublished,
        publishedAt,
      },
    });

    logSecurityEvent("ADMIN_ISSUE_CREATED", {
      ip: getClientIp(req),
      actorId: session.userId,
      issueId: issue.id,
      title: issue.title,
    });

    revalidatePath(BASE_PATH);
    revalidatePath(`${BASE_PATH}/issue/current`);
    revalidatePath(`${BASE_PATH}/issue/archive`);
    revalidatePath("/", "layout");
    return NextResponse.json({ issue, coverCompression: uploadedCover }, { status: 201 });
  } catch (err) {
    return safeApiError("api/issues POST", err, "Failed to create issue.", 500);
  }
}
