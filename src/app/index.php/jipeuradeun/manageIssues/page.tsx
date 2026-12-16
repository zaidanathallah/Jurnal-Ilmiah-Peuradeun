import React from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isManagerRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { ManageIssuesClient } from "@/components/peuradeun/ManageIssuesClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Manage Issues",
};

export default async function ManageIssuesPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect(`${BASE_PATH}/login?next=${encodeURIComponent(`${BASE_PATH}/manageIssues`)}`);
  }
  if (!isManagerRole(session.role)) {
    redirect(`${BASE_PATH}/submissions`);
  }

  const [issues, users] = await Promise.all([
    prisma.issue.findMany({
      include: { _count: { select: { articles: { where: { status: "PUBLISHED" } } } } },
      orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
    }),
    prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        affiliation: true,
        role: true,
        isActive: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <OjsShell>
      <ManageIssuesClient
        initialIssues={issues.map((i) => ({
          id: i.id,
          volume: i.volume,
          number: i.number,
          year: i.year,
          title: i.title,
          publishedAt: i.publishedAt ? i.publishedAt.toISOString() : null,
          coverImage: i.coverImage,
          isPublished: i.isPublished,
          isCurrent: i.isCurrent,
          articleCount: i._count.articles,
        }))}
        initialUsers={users}
      />
    </OjsShell>
  );
}
