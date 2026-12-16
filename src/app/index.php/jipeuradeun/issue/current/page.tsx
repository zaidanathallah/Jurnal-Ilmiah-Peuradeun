import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { CurrentIssueSection } from "@/components/peuradeun/CurrentIssueSection";
import { getCurrentIssueWithArticles } from "@/lib/queries";
import { BASE_PATH } from "@/lib/ojs-constants";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const issue = await getCurrentIssueWithArticles();
  return {
    title: issue ? issue.title : "Current Issue",
  };
}

export default async function CurrentIssuePage() {
  const issue = await getCurrentIssueWithArticles();

  return (
    <OjsShell>
      <div className="page page_issue">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>Current</span>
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
