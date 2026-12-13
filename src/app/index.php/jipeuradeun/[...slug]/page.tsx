import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { StaticEditorialView } from "@/components/peuradeun/StaticEditorialView";

export const dynamic = "force-dynamic";

const SLUG_ALIASES: Record<string, string> = {
  privacy_stat: "about/privacy",
  screport: "plagiarism",
  "about/pub_principles": "ethics",
  reviewer_ethics: "ethics",
  reviewpolicy: "reviewprocess",
  reviewerguide: "reviewer",
};

function normalizeSlug(parts: string[]): string {
  const joined = parts.join("/");
  return SLUG_ALIASES[joined] || joined;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const normalized = normalizeSlug(slug);
  const page = await prisma.staticPage.findUnique({ where: { slug: normalized } });
  return {
    title: page?.title || "Editorial Information",
  };
}

export default async function StaticOjsCatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const normalized = normalizeSlug(slug);

  let page = await prisma.staticPage.findUnique({
    where: { slug: normalized },
  });

  if (!page) {
    // Case-insensitive lookup fallback
    const all = await prisma.staticPage.findMany();
    page =
      all.find((p) => p.slug.toLowerCase() === normalized.toLowerCase()) || null;
  }

  if (!page) {
    notFound();
  }

  return (
    <OjsShell>
      <StaticEditorialView title={page.title} contentHtml={page.contentHtml} />
    </OjsShell>
  );
}
