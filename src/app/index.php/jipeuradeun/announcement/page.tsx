import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Calendar, ChevronRight } from "lucide-react";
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

        <h1>Announcements</h1>

        <ul className="cmp_announcements">
          {announcements.map((ann) => (
            <li key={ann.id}>
              <article className="obj_announcement_summary">
                <h2>
                  <Link href={`${BASE_PATH}/announcement/view/${ann.id}`}>
                    {ann.title}
                  </Link>
                </h2>
                <div className="date">
                  <Calendar size={14} className="text-[#112db5]" aria-hidden="true" />
                  <span>{new Date(ann.publishedAt).toISOString().slice(0, 10)}</span>
                </div>
                <div
                  className="summary jip-static-html"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeEditorialHtml(ann.summary || ann.contentHtml),
                  }}
                />
                <Link
                  href={`${BASE_PATH}/announcement/view/${ann.id}`}
                  className="read_more"
                >
                  <span>Read More</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </Link>
              </article>
            </li>
          ))}
        </ul>

        {announcements.length === 0 && (
          <div className="cmp_notification notice">
            No announcements currently posted.
          </div>
        )}
      </div>
    </OjsShell>
  );
}
