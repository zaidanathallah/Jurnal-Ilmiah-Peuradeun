import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { serveGalleyBinary } from "@/lib/galley-download";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ galleyId: string }> }
) {
  const { galleyId: rawId } = await context.params;
  const galleyId = Number(rawId);
  if (!Number.isInteger(galleyId) || galleyId <= 0) {
    return NextResponse.json({ error: "Invalid galley ID." }, { status: 400 });
  }

  const galley = await prisma.articleGalley.findFirst({
    where: { OR: [{ id: galleyId }, { upstreamId: String(galleyId) }] },
    include: {
      article: {
        select: { id: true, status: true, submitterId: true },
      },
    },
  });

  if (!galley) {
    return NextResponse.json({ error: "Galley not found." }, { status: 404 });
  }

  if (galley.article.status !== "PUBLISHED") {
    const session = await getCurrentSession();
    const allowed =
      session &&
      (isEditorialRole(session.role) || galley.article.submitterId === session.userId);
    if (!allowed) {
      return NextResponse.json(
        { error: session ? "Forbidden." : "Authentication required." },
        { status: session ? 403 : 401 }
      );
    }
  }

  return serveGalleyBinary(req, galley, galley.article.status);
}
