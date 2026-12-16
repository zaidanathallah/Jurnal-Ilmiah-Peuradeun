import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { processUploadedImageFile } from "@/lib/upload-pipeline";
import { enforceRateLimit, getClientIp, logSecurityEvent, safeApiError, verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const rateBlocked = enforceRateLimit(req, "api:upload-image", 20, 60_000);
    if (rateBlocked) return rateBlocked;

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Editorial privileges required." }, { status: 403 });
    }

    const cl = Number(req.headers.get("content-length") || "0");
    if (cl > 11 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Image upload exceeds maximum allowed size (10 MB)." },
        { status: 413 }
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "Invalid multipart image payload." }, { status: 400 });
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: "Image file is required." }, { status: 400 });
    }

    const rawKind = String(formData.get("kind") || "cover").toLowerCase();
    const kind: "cover" | "banner" | "logo" =
      rawKind === "banner" || rawKind === "logo" ? rawKind : "cover";

    const processed = await processUploadedImageFile(file, {
      kind,
      fileNamePrefix: kind,
    });
    if (!processed.ok) {
      logSecurityEvent("INVALID_UPLOAD", {
        ip: getClientIp(req),
        userId: session.userId,
        fileName: file.name,
        reason: processed.error,
      });
      return NextResponse.json({ error: processed.error }, { status: processed.status });
    }

    return NextResponse.json({ ok: true, image: processed.image }, { status: 201 });
  } catch (err) {
    return safeApiError("api/uploads/image POST", err, "Failed to process image upload.", 500);
  }
}
