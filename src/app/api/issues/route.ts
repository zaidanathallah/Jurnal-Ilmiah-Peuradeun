import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isManagerRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";

export async function GET() {
  try {
    const issues = await prisma.issue.findMany({
      include: {
        _count: { select: { articles: { where: { status: "PUBLISHED" } } } },
      },
      orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
    });
    return NextResponse.json({ issues });
  } catch (err) {
    console.error("[api/issues GET]", err);
    return NextResponse.json({ error: "Failed to load issues." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session || !isManagerRole(session.role)) {
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }

    const body = await req.json();
    const volume = Number(body.volume);
    const number = Number(body.number);
    const year = Number(body.year);
    const title = String(
      body.title || `Vol. ${volume} No. ${number} (${year}): Jurnal Ilmiah Peuradeun`
    ).trim();
    const description = body.description ? String(body.description).trim() : null;
    const isCurrent = Boolean(body.isCurrent);
    const isPublished = body.isPublished !== false;
    const publishedAt = body.publishedAt ? new Date(body.publishedAt) : new Date();

    if (!volume || !number || !year) {
      return NextResponse.json({ error: "Volume, number, and year are required." }, { status: 400 });
    }

    if (isCurrent) {
      await prisma.issue.updateMany({ data: { isCurrent: false } });
    }

    const issue = await prisma.issue.create({
      data: {
        volume,
        number,
        year,
        title,
        description,
        isCurrent,
        isPublished,
        publishedAt,
      },
    });

    revalidatePath(BASE_PATH);
    revalidatePath(`${BASE_PATH}/issue/current`);
    revalidatePath(`${BASE_PATH}/issue/archive`);
    return NextResponse.json({ issue }, { status: 201 });
  } catch (err) {
    console.error("[api/issues POST]", err);
    return NextResponse.json({ error: "Failed to create issue." }, { status: 500 });
  }
}
