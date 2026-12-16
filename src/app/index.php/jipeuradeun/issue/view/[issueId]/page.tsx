import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { CurrentIssueSection } from "@/components/peuradeun/CurrentIssueSection";
import { getIssueByIdWithArticles } from "@/lib/queries";
import { BASE_PATH } from "@/lib/ojs-constants";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ issueId: string }>;
}): Promise<Metadata> {
  const { issueId } = await params;
  const issue = await getIssueByIdWithArticles(Number(issueId));
  return {
    title: issue ? issue.title : "Issue Not Found",
  };
}

export default async function IssueViewPage({
  params,
}: {
  params: Promise<{ issueId: string }>;
}) {
  const { issueId } = await params;
  const id = Number(issueId);
  if (Number.isNaN(id)) notFound();

  const issue = await getIssueByIdWithArticles(id);
  if (!issue || !issue.isPublished) notFound();

  return (
    <OjsShell>
      <div className="page page_issue">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li>
              <Link href={`${BASE_PATH}/issue/archive`}>Archives</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>{issue.title}</span>
            </li>
          </ol>
        </nav>

        <CurrentIssueSection
          issue={issue}
          showSectionLabel={false}
          showCover
          showViewAll={false}
        />
      </div>
    </OjsShell>
  );
}
