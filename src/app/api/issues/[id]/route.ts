import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isManagerRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import { processUploadedImageFile, type ProcessedUploadedImage } from "@/lib/upload-pipeline";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { updateIssueSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function PATCH(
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
    if (!isManagerRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }

    const { id } = await context.params;
    const issueId = Number(id);
    if (!Number.isInteger(issueId) || issueId <= 0) {
      return NextResponse.json({ error: "Invalid issue ID." }, { status: 400 });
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
          fileNamePrefix: `issue-${issueId}`,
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

    const parsed = updateIssueSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid issue update payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const isCurrentBool =
      d.isCurrent === undefined ? undefined : d.isCurrent === true || d.isCurrent === "true";
    const isPublishedBool =
      d.isPublished === undefined ? undefined : d.isPublished === true || d.isPublished === "true";

    if (isCurrentBool === true) {
      await prisma.issue.updateMany({ data: { isCurrent: false } });
    }

    const data: Record<string, unknown> = {};
    if (d.volume !== undefined) data.volume = d.volume;
    if (d.number !== undefined) data.number = d.number;
    if (d.year !== undefined) data.year = d.year;
    if (d.title !== undefined) data.title = d.title;
    if (d.description !== undefined) data.description = d.description ? d.description.trim() : null;
    if (uploadedCover?.publicUrl) data.coverImage = uploadedCover.publicUrl;
    else if (d.coverImage) data.coverImage = d.coverImage;
    if (isCurrentBool !== undefined) data.isCurrent = isCurrentBool;
    if (isPublishedBool !== undefined) data.isPublished = isPublishedBool;
    if (d.publishedAt !== undefined) {
      data.publishedAt = d.publishedAt ? parseSafeDate(d.publishedAt) : null;
    }

    const issue = await prisma.issue.update({
      where: { id: issueId },
      data,
    });

    logSecurityEvent("ADMIN_ISSUE_UPDATED", {
      ip: getClientIp(req),
      actorId: session.userId,
      issueId,
      isCurrent: issue.isCurrent,
    });

    revalidatePath(BASE_PATH);
    revalidatePath(`${BASE_PATH}/issue/current`);
    revalidatePath(`${BASE_PATH}/issue/archive`);
    revalidatePath(`${BASE_PATH}/issue/view/${issueId}`);
    revalidatePath("/", "layout");
    return NextResponse.json({ issue, coverCompression: uploadedCover });
  } catch (err) {
    return safeApiError("api/issues/[id] PATCH", err, "Failed to update issue.", 500);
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
    if (!isManagerRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }

    const { id } = await context.params;
    const issueId = Number(id);
    if (!Number.isInteger(issueId) || issueId <= 0) {
      return NextResponse.json({ error: "Invalid issue ID." }, { status: 400 });
    }

    await prisma.issue.delete({ where: { id: issueId } });
    logSecurityEvent("ADMIN_ISSUE_DELETED", {
      ip: getClientIp(req),
      actorId: session.userId,
      issueId,
    });

    revalidatePath(`${BASE_PATH}/issue/archive`);
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError("api/issues/[id] DELETE", err, "Failed to delete issue.", 500);
  }
}
