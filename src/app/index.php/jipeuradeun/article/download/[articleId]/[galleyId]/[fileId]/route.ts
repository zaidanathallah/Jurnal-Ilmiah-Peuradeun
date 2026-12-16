import { NextRequest } from "next/server";
import { handleGalleyDownload } from "@/lib/galley-download";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ articleId: string; galleyId: string; fileId: string }> }
) {
  const { articleId, galleyId } = await context.params;
  return handleGalleyDownload(req, articleId, galleyId);
}
