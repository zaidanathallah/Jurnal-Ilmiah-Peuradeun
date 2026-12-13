import React from "react";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";
import { PdfGalleyViewer } from "@/components/peuradeun/PdfGalleyViewer";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ articleId: string; galleyId: string }>;
}): Promise<Metadata> {
  const { articleId } = await params;
  const article = await prisma.article.findUnique({
    where: { id: Number(articleId) },
    select: { title: true },
  });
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

  const article = await prisma.article.findUnique({
    where: { id: artId },
    include: { galleys: true },
  });
  if (!article) notFound();

  if (article.status !== "PUBLISHED") {
    const session = await getCurrentSession();
    const allowed =
      session && (isEditorialRole(session.role) || article.submitterId === session.userId);
    if (!allowed) notFound();
  }

  const galley = article.galleys.find((g) => g.id === galId);
  if (!galley) notFound();

  if (galley.type === "ABSTRACT" || !galley.filePath) {
    redirect(`${BASE_PATH}/article/view/${artId}`);
  }

  return (
    <PdfGalleyViewer
      articleId={artId}
      galleyId={galley.id}
      title={article.title}
      pageCount={galley.pageCount}
      doi={article.doi}
    />
  );
}
