import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { clearAllPdfCacheFiles, getStorageUsageStats } from "@/lib/storage";
import { safeApiError, verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      return NextResponse.json({ error: "Editorial privileges required." }, { status: 403 });
    }

    const cleared = clearAllPdfCacheFiles();
    await prisma.articleGalley.updateMany({
      where: {
        sourceOrigin: "UPSTREAM",
        filePath: { startsWith: "storage/pdf-cache/" },
      },
      data: { filePath: null, cachedAt: null },
    });

    revalidatePath("/", "layout");
    return NextResponse.json({
      ok: true,
      cleared,
      storage: getStorageUsageStats(),
    });
  } catch (err) {
    return safeApiError("api/sync/clear-cache POST", err, "Failed to clear PDF cache.", 500);
  }
}
