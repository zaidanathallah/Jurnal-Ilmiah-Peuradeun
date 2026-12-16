import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Megaphone, Calendar } from "lucide-react";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { getPublishedAnnouncements } from "@/lib/queries";
import { BASE_PATH } from "@/lib/ojs-constants";
import { sanitizeEditorialHtml } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Announcements",
};

export default async function AnnouncementsPage() {
  const announcements = await getPublishedAnnouncements(50);

  return (
    <OjsShell>
      <div className="page page_announcements">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>Announcements</span>
            </li>
          </ol>
        </nav>

        <h1 className="jip-page-banner flex items-center gap-2.5">
          <Megaphone size={22} />
          <span>Announcements</span>
        </h1>

        {announcements.length === 0 ? (
          <div className="rounded-xl border border-[#e4e2ec] bg-[#f7f7fd] p-6 text-sm text-[#5d5f73] font-display">
            No announcements currently posted.
          </div>
        ) : (
          <div className="space-y-4">
            {announcements.map((ann) => (
              <article
                key={ann.id}
                className="rounded-2xl border border-[#e4e2ec] bg-white p-5 shadow-sm"
              >
                <div className="flex items-center gap-1.5 font-display text-xs text-[#8a6a0e] font-bold mb-1">
                  <Calendar size={13} className="text-[#c9a227]" />
                  <span>{new Date(ann.publishedAt).toISOString().slice(0, 10)}</span>
                </div>
                <h2 className="m-0 font-display text-lg font-bold text-[#0f14b6]">
                  <Link
                    href={`${BASE_PATH}/announcement/view/${ann.id}`}
                    className="text-[#0f14b6] no-underline hover:underline"
                  >
                    {ann.title}
                  </Link>
                </h2>
                <div
                  className="jip-static-html mt-2 text-sm text-[#1d1d2b] leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: sanitizeEditorialHtml(ann.contentHtml) }}
                />
              </article>
            ))}
          </div>
        )}
      </div>
    </OjsShell>
  );
}
