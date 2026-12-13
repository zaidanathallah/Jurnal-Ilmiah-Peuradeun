import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { readStorageFile } from "@/lib/storage";

export async function handleGalleyDownload(
  req: NextRequest,
  articleIdRaw: string,
  galleyIdRaw: string
) {
  const articleId = Number(articleIdRaw);
  const galleyId = Number(galleyIdRaw);
  if (Number.isNaN(articleId) || Number.isNaN(galleyId)) {
    return NextResponse.json({ error: "Invalid identifier." }, { status: 400 });
  }

  const article = await prisma.article.findUnique({
    where: { id: articleId },
    include: { galleys: true },
  });

  if (!article) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }

  if (article.status !== "PUBLISHED") {
    const session = await getCurrentSession();
    const allowed =
      session && (isEditorialRole(session.role) || article.submitterId === session.userId);
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
  }

  const galley =
    article.galleys.find((g) => g.id === galleyId) ||
    article.galleys.find((g) => g.type === "PDF");

  if (!galley || !galley.filePath) {
    return NextResponse.json({ error: "PDF galley file not found." }, { status: 404 });
  }

  const fileBuf = readStorageFile(galley.filePath);
  if (!fileBuf) {
    return NextResponse.json({ error: "Galley file missing on disk." }, { status: 404 });
  }

  const inline = req.nextUrl.searchParams.get("inline") === "1";
  if (!inline && article.status === "PUBLISHED") {
    await prisma.$transaction([
      prisma.articleGalley.update({
        where: { id: galley.id },
        data: { downloads: { increment: 1 } },
      }),
      prisma.article.update({
        where: { id: article.id },
        data: { pdfDownloads: { increment: 1 } },
      }),
    ]);
  }

  const safeName = (galley.fileName || `jip-article-${articleId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "_");
  return new NextResponse(new Uint8Array(fileBuf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
      "Content-Length": String(fileBuf.length),
      "Cache-Control": "public, max-age=300",
    },
  });
}
