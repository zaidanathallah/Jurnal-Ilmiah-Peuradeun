import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST() {
  try {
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
