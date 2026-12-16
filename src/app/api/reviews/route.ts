import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole, isReviewerOrEditor } from "@/lib/auth";
import {
  getClientIp,
  logSecurityEvent,
  parseSafeDate,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { reviewActionSchema } from "@/lib/validators";
import { sendReviewerInvitationEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isReviewerOrEditor(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = reviewActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid review payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;

    if (d.action === "assign") {
      if (!isEditorialRole(session.role)) {
        return NextResponse.json(
          { error: "Editorial role required to assign reviewers." },
          { status: 403 }
        );
      }
      if (!d.articleId || !d.reviewerId) {
        return NextResponse.json(
          { error: "articleId and reviewerId are required." },
          { status: 400 }
        );
      }

      const [articleRow, reviewerRow] = await Promise.all([
        prisma.article.findUnique({
          where: { id: d.articleId },
          select: { id: true, title: true, abstract: true },
        }),
        prisma.user.findUnique({
          where: { id: d.reviewerId },
          select: { id: true, fullName: true, email: true, isActive: true },
        }),
      ]);
      if (!articleRow || !reviewerRow || !reviewerRow.isActive) {
        return NextResponse.json({ error: "Article or active reviewer not found." }, { status: 404 });
      }

      const dueDate = parseSafeDate(d.dueDate) || new Date(Date.now() + 14 * 86400000);

      const assignment = await prisma.reviewAssignment.create({
        data: {
          articleId: d.articleId,
          reviewerId: d.reviewerId,
          assignedById: session.userId,
          round: d.round || 1,
          status: "PENDING",
          dueDate,
        },
        include: { reviewer: { select: { id: true, fullName: true, email: true } } },
      });

      await prisma.article.update({
        where: { id: d.articleId },
        data: { status: "UNDER_REVIEW" },
      });

      await prisma.editorialLog.create({
        data: {
          articleId: d.articleId,
          actorId: session.userId,
          actorName: session.fullName,
          stage: "UNDER_REVIEW",
          action: `Assigned reviewer ${assignment.reviewer.fullName}`,
        },
      });

      try {
        await sendReviewerInvitationEmail({
          articleId: articleRow.id,
          title: articleRow.title,
          abstract: articleRow.abstract,
          reviewerName: reviewerRow.fullName,
          reviewerEmail: reviewerRow.email,
          dueDate,
        });
      } catch {
        // Logged internally
      }

      revalidatePath("/", "layout");
      return NextResponse.json({ assignment }, { status: 201 });
    }

    if (!d.assignmentId) {
      return NextResponse.json({ error: "assignmentId is required." }, { status: 400 });
    }

    const existing = await prisma.reviewAssignment.findUnique({ where: { id: d.assignmentId } });
    if (!existing) {
      return NextResponse.json({ error: "Review assignment not found." }, { status: 404 });
    }
    if (existing.reviewerId !== session.userId && !isEditorialRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const updated = await prisma.reviewAssignment.update({
      where: { id: d.assignmentId },
      data: {
        status: "COMPLETED",
        recommendation: d.recommendation,
        commentsToAuthor: d.commentsToAuthor,
        commentsToEditor: d.commentsToEditor,
        completedAt: new Date(),
      },
    });

    await prisma.editorialLog.create({
      data: {
        articleId: existing.articleId,
        actorId: session.userId,
        actorName: session.fullName,
        stage: "UNDER_REVIEW",
        action: `Submitted peer review recommendation: ${d.recommendation}`,
        notes: d.commentsToAuthor.slice(0, 300),
      },
    });

    revalidatePath("/", "layout");
    return NextResponse.json({ assignment: updated });
  } catch (err) {
    return safeApiError("api/reviews POST", err, "Failed to process review.", 500);
  }
}
