import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const rateBlocked = enforceRateLimit(req, "public:visitor", 60, 60_000);
    if (rateBlocked) return rateBlocked;

    const existing = await prisma.visitorStat.findUnique({ where: { id: 1 } });
    if (!existing) {
      return NextResponse.json({ ok: true });
    }
    const updated = await prisma.visitorStat.update({
      where: { id: 1 },
      data: {
        totalPageviews: { increment: 1 },
        todayPageviews: { increment: 1 },
        monthPageviews: { increment: 1 },
      },
    });
    return NextResponse.json({ stat: updated });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
