import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole, isManagerRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { createIssueSchema } from "@/lib/validators";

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

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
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
    const isCurrent = Boolean(d.isCurrent);
    const isPublished = d.isPublished !== false;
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
    return NextResponse.json({ issue }, { status: 201 });
  } catch (err) {
    return safeApiError("api/issues POST", err, "Failed to create issue.", 500);
  }
}
