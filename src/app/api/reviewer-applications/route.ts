import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  enforceRateLimit,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { reviewerApplicationSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const rateBlocked = enforceRateLimit(req, "public:reviewer-application", 5, 60_000);
    if (rateBlocked) return rateBlocked;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = reviewerApplicationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reviewer application data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const app = await prisma.reviewerApplication.create({
      data: {
        fullName: d.fullName,
        email: d.email,
        affiliation: d.affiliation,
        country: d.country,
        orcid: d.orcid || null,
        expertise: d.expertise,
        bio: d.bio || null,
      },
    });

    revalidatePath("/", "layout");
    return NextResponse.json({ application: app }, { status: 201 });
  } catch (err) {
    return safeApiError(
      "api/reviewer-applications POST",
      err,
      "Failed to submit reviewer application.",
      500
    );
  }
}
