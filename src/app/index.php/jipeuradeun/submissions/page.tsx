import React from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { EditorialDashboardClient } from "@/components/peuradeun/EditorialDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Editorial & Submissions",
};

export default async function SubmissionsDashboardPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect(`${BASE_PATH}/login?next=${encodeURIComponent(`${BASE_PATH}/submissions`)}`);
  }

  const editorial = isEditorialRole(session.role);

  const [articles, issues, reviewers] = await Promise.all([
    prisma.article.findMany({
      where: editorial
        ? undefined
        : {
            OR: [
              { submitterId: session.userId },
              { reviews: { some: { reviewerId: session.userId } } },
            ],
          },
      include: {
        issue: { select: { id: true, title: true, volume: true, number: true, year: true } },
        authors: { orderBy: { order: "asc" } },
        galleys: true,
        reviews: {
          include: { reviewer: { select: { id: true, fullName: true, email: true } } },
          orderBy: { createdAt: "desc" },
        },
        logs: { orderBy: { createdAt: "desc" }, take: 15 },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    }),
    prisma.issue.findMany({
      select: { id: true, volume: true, number: true, year: true, title: true, isCurrent: true },
      orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
    }),
    editorial
      ? prisma.user.findMany({
          where: { role: { in: ["REVIEWER", "EDITOR_IN_CHIEF", "MANAGING_EDITOR", "SECTION_EDITOR"] } },
          select: { id: true, fullName: true, email: true, affiliation: true },
          orderBy: { fullName: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const serialized = articles.map((a) => ({
    ...a,
    createdAt: a.createdAt.toISOString(),
    publishedAt: a.publishedAt ? a.publishedAt.toISOString() : null,
    logs: a.logs.map((l) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    })),
  }));

  return (
    <OjsShell>
      <EditorialDashboardClient
        session={session}
        initialArticles={serialized}
        issues={issues}
        reviewers={reviewers}
      />
    </OjsShell>
  );
}
