import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { assertInsideDir, nodeStreamToWebReadable } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PUBLIC_UPLOADS_ROOT = path.resolve(process.cwd(), "public", "uploads");
const MIME_BY_EXT: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: rawSegments } = await context.params;
  if (!Array.isArray(rawSegments) || rawSegments.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  for (const seg of rawSegments) {
    if (!seg || seg.includes("..") || seg.includes("\0") || seg.includes("/") || seg.includes("\\")) {
      return NextResponse.json({ error: "Forbidden path" }, { status: 400 });
    }
  }

  const absTarget = assertInsideDir(
    PUBLIC_UPLOADS_ROOT,
    path.resolve(PUBLIC_UPLOADS_ROOT, ...rawSegments)
  );
  const ext = path.extname(absTarget).toLowerCase();
  const contentType = MIME_BY_EXT[ext];
  if (!contentType || !fs.existsSync(absTarget)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const stat = fs.statSync(absTarget);
  if (!stat.isFile()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const stream = nodeStreamToWebReadable(fs.createReadStream(absTarget));
  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(stat.size),
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
    },
  });
}
