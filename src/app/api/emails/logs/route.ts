import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { getPublicSmtpSummary } from "@/lib/mailer";
import { safeApiError } from "@/lib/security";

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      return NextResponse.json({ error: "Editorial privileges required." }, { status: 403 });
    }

    const limitParam = Number(req.nextUrl.searchParams.get("limit") || "60");
    const take = Number.isInteger(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 60;

    const [logs, totalCount] = await Promise.all([
      prisma.emailLog.findMany({
        orderBy: [{ sentAt: "desc" }, { id: "desc" }],
        take,
      }),
      prisma.emailLog.count(),
    ]);

    return NextResponse.json({
      smtp: getPublicSmtpSummary(),
      totalCount,
      logs,
    });
  } catch (err) {
    return safeApiError("api/emails/logs GET", err, "Failed to load email logs.", 500);
  }
}
