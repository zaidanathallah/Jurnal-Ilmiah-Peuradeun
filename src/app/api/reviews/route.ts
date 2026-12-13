import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole, isReviewerOrEditor } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session || !isReviewerOrEditor(session.role)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const body = await req.json();
    const action = String(body.action || "submit_review");

    if (action === "assign") {
      if (!isEditorialRole(session.role)) {
        return NextResponse.json({ error: "Editorial role required to assign reviewers." }, { status: 403 });
      }
      const articleId = Number(body.articleId);
      const reviewerId = String(body.reviewerId);
      const dueDate = body.dueDate ? new Date(body.dueDate) : new Date(Date.now() + 14 * 86400000);

      const assignment = await prisma.reviewAssignment.create({
        data: {
          articleId,
          reviewerId,
          assignedById: session.userId,
          round: Number(body.round || 1),
          status: "PENDING",
          dueDate,
        },
        include: { reviewer: { select: { id: true, fullName: true, email: true } } },
      });

      await prisma.article.update({
        where: { id: articleId },
        data: { status: "UNDER_REVIEW" },
      });

      await prisma.editorialLog.create({
        data: {
          articleId,
          actorId: session.userId,
          actorName: session.fullName,
          stage: "UNDER_REVIEW",
          action: `Assigned reviewer ${assignment.reviewer.fullName}`,
        },
      });

      return NextResponse.json({ assignment }, { status: 201 });
    }

    // Submit peer-review evaluation
    const assignmentId = Number(body.assignmentId);
    const existing = await prisma.reviewAssignment.findUnique({ where: { id: assignmentId } });
    if (!existing) {
      return NextResponse.json({ error: "Review assignment not found." }, { status: 404 });
    }
    if (existing.reviewerId !== session.userId && !isEditorialRole(session.role)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const recommendation = String(body.recommendation || "ACCEPT");
    const commentsToAuthor = String(body.commentsToAuthor || "");
    const commentsToEditor = String(body.commentsToEditor || "");

    const updated = await prisma.reviewAssignment.update({
      where: { id: assignmentId },
      data: {
        status: "COMPLETED",
        recommendation,
        commentsToAuthor,
        commentsToEditor,
        completedAt: new Date(),
      },
    });

    await prisma.editorialLog.create({
      data: {
        articleId: existing.articleId,
        actorId: session.userId,
        actorName: session.fullName,
        stage: "UNDER_REVIEW",
        action: `Submitted peer review recommendation: ${recommendation}`,
        notes: commentsToAuthor.slice(0, 300),
      },
    });

    return NextResponse.json({ assignment: updated });
  } catch (err) {
    console.error("[api/reviews POST]", err);
    return NextResponse.json({ error: "Failed to process review." }, { status: 500 });
  }
}
