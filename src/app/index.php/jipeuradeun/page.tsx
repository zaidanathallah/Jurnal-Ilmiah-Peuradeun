import React from "react";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { HeroJournalProfile } from "@/components/peuradeun/HeroJournalProfile";
import { CurrentIssueSection } from "@/components/peuradeun/CurrentIssueSection";
import { getCurrentIssueWithArticles } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function PeuradeunHomePage() {
  const currentIssue = await getCurrentIssueWithArticles();

  return (
    <OjsShell>
      <div className="page_index_journal">
        <HeroJournalProfile />
        <CurrentIssueSection issue={currentIssue} showSectionLabel showViewAll />
      </div>
    </OjsShell>
  );
}
