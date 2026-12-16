import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { BASE_PATH } from "@/lib/ojs-constants";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { StaticEditorialView } from "@/components/peuradeun/StaticEditorialView";
import { ReviewerApplicationForm } from "@/components/peuradeun/ReviewerApplicationForm";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Become a Reviewer",
};

export default async function BecomeAReviewerPage() {
  const staticPage = await prisma.staticPage.findUnique({
    where: { slug: "becomeareviewer" },
  });

  return (
    <OjsShell>
      <div className="space-y-6">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>Become a Reviewer</span>
            </li>
          </ol>
        </nav>

        <ReviewerApplicationForm />

        {staticPage && (
          <StaticEditorialView title={staticPage.title} contentHtml={staticPage.contentHtml} />
        )}
      </div>
    </OjsShell>
  );
}
