import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isManagerRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { updateIssueSchema } from "@/lib/validators";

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

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = updateIssueSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid issue update payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.isCurrent === true) {
      await prisma.issue.updateMany({ data: { isCurrent: false } });
    }

    const data: Record<string, unknown> = {};
    if (d.volume !== undefined) data.volume = d.volume;
    if (d.number !== undefined) data.number = d.number;
    if (d.year !== undefined) data.year = d.year;
    if (d.title !== undefined) data.title = d.title;
    if (d.description !== undefined) data.description = d.description ? d.description.trim() : null;
    if (d.isCurrent !== undefined) data.isCurrent = d.isCurrent;
    if (d.isPublished !== undefined) data.isPublished = d.isPublished;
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
    return NextResponse.json({ issue });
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
    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeApiError("api/issues/[id] DELETE", err, "Failed to delete issue.", 500);
  }
}
