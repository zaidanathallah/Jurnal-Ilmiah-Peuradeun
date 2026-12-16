import React from "react";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import { PdfGalleyViewer } from "@/components/peuradeun/PdfGalleyViewer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ articleId: string; galleyId: string }>;
}): Promise<Metadata> {
  const { articleId } = await params;
  const artId = Number(articleId);
  const article = Number.isInteger(artId)
    ? await prisma.article.findFirst({
        where: { OR: [{ id: artId }, { sourceId: artId }, { upstreamId: articleId }] },
        select: { title: true },
      })
    : null;
  return {
    title: article ? `View of ${article.title}` : "View PDF Galley",
  };
}

export default async function GalleyViewerPage({
  params,
}: {
  params: Promise<{ articleId: string; galleyId: string }>;
}) {
  const { articleId, galleyId } = await params;
  const artId = Number(articleId);
  const galId = Number(galleyId);
  if (Number.isNaN(artId) || Number.isNaN(galId)) notFound();

  const article = await prisma.article.findFirst({
    where: { OR: [{ id: artId }, { sourceId: artId }, { upstreamId: articleId }] },
    include: { galleys: true },
  });
  if (!article) notFound();

  if (article.status !== "PUBLISHED") {
    const session = await getCurrentSession();
    const allowed =
      session && (isEditorialRole(session.role) || article.submitterId === session.userId);
    if (!allowed) notFound();
  }

  const galley =
    article.galleys.find((g) => g.id === galId) ||
    article.galleys.find((g) => g.upstreamId === String(galId)) ||
    article.galleys.find((g) => g.type === "PDF");
  if (!galley) notFound();

  if (galley.type === "ABSTRACT" || (!galley.filePath && !galley.sourcePdfUrl)) {
    redirect(`${BASE_PATH}/article/view/${article.id}`);
  }

  return (
    <PdfGalleyViewer
      articleId={article.id}
      galleyId={galley.id}
      title={article.title}
      pageCount={galley.pageCount}
      doi={article.doi}
    />
  );
}
