import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { sendTestOjsEmail } from "@/lib/mailer";
import { safeApiError, verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const testEmailSchema = z.object({
  to: z.string().trim().email("Valid recipient email address is required.").max(191),
});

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

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = testEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email address." },
        { status: 400 }
      );
    }

    const result = await sendTestOjsEmail({
      to: parsed.data.to,
      triggeredBy: `${session.fullName} (${session.role})`,
    });

    return NextResponse.json({ ok: result.status !== "FAILED", result });
  } catch (err) {
    return safeApiError("api/emails/test POST", err, "Failed to send test email.", 500);
  }
}
