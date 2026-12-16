import React from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { EditorialDashboardClient } from "@/components/peuradeun/EditorialDashboardClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Editorial & Submissions",
};

export default async function SubmissionsDashboardPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect(`${BASE_PATH}/login?next=${encodeURIComponent(`${BASE_PATH}/submissions`)}`);
  }

  const editorial = isEditorialRole(session.role);

  const dashboardSelect = {
    id: true,
    title: true,
    subtitle: true,
    abstract: true,
    keywords: true,
    section: true,
    status: true,
    doi: true,
    pages: true,
    issueId: true,
    manuscriptName: true,
    manuscriptPath: true,
    createdAt: true,
    publishedAt: true,
    issue: { select: { id: true, title: true, volume: true, number: true, year: true } },
    authors: { orderBy: { order: "asc" as const } },
    galleys: true,
    reviews: {
      include: { reviewer: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: "desc" as const },
    },
    logs: { orderBy: { createdAt: "desc" as const }, take: 15 },
  };

  const [articles, issues, reviewers] = await Promise.all([
    editorial
      ? Promise.all([
          prisma.article.findMany({
            where: { status: { not: "PUBLISHED" } },
            select: dashboardSelect,
            orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          }),
          prisma.article.findMany({
            where: { status: "PUBLISHED" },
            select: dashboardSelect,
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: 80,
          }),
        ]).then(([pending, published]) => [...pending, ...published])
      : prisma.article.findMany({
          where: {
            OR: [
              { submitterId: session.userId },
              { reviews: { some: { reviewerId: session.userId } } },
            ],
          },
          select: dashboardSelect,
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
