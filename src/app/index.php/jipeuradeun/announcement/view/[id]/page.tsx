import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Calendar } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { BASE_PATH } from "@/lib/ojs-constants";
import { sanitizeEditorialHtml } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const num = Number(id);
  const ann = Number.isInteger(num)
    ? await prisma.announcement.findFirst({
        where: { OR: [{ id: num }, { upstreamId: String(num) }] },
      })
    : null;
  return { title: ann?.title || "Announcement" };
}

export default async function AnnouncementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const num = Number(id);
  if (!Number.isInteger(num) || num <= 0) notFound();

  const ann = await prisma.announcement.findFirst({
    where: { OR: [{ id: num }, { upstreamId: String(num) }] },
  });
  if (!ann || !ann.isPublished) notFound();

  return (
    <OjsShell>
      <div className="page page_announcement">
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li>
              <Link href={`${BASE_PATH}/announcement`}>Announcements</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>{ann.title}</span>
            </li>
          </ol>
        </nav>

        <h1 className="jip-page-banner">{ann.title}</h1>
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-[#eceefc] px-3 py-1 font-display text-xs font-bold text-[#0f14b6]">
          <Calendar size={13} className="text-[#c9a227]" />
          <span>{new Date(ann.publishedAt).toISOString().slice(0, 10)}</span>
        </div>

        <article
          className="jip-static-html rounded-2xl border border-[#e4e2ec] bg-white p-6 text-sm leading-relaxed text-[#1d1d2b]"
          dangerouslySetInnerHTML={{ __html: sanitizeEditorialHtml(ann.contentHtml) }}
        />
      </div>
    </OjsShell>
  );
}
