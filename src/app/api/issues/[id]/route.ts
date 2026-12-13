import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isManagerRole } from "@/lib/auth";
import { BASE_PATH } from "@/lib/ojs-constants";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentSession();
    if (!session || !isManagerRole(session.role)) {
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }

    const { id } = await context.params;
    const issueId = Number(id);
    const body = await req.json();

    if (body.isCurrent === true) {
      await prisma.issue.updateMany({ data: { isCurrent: false } });
    }

    const data: Record<string, unknown> = {};
    if (body.volume !== undefined) data.volume = Number(body.volume);
    if (body.number !== undefined) data.number = Number(body.number);
    if (body.year !== undefined) data.year = Number(body.year);
    if (body.title !== undefined) data.title = String(body.title).trim();
    if (body.description !== undefined) data.description = body.description ? String(body.description) : null;
    if (body.isCurrent !== undefined) data.isCurrent = Boolean(body.isCurrent);
    if (body.isPublished !== undefined) data.isPublished = Boolean(body.isPublished);
    if (body.publishedAt !== undefined) data.publishedAt = body.publishedAt ? new Date(body.publishedAt) : null;

    const issue = await prisma.issue.update({
      where: { id: issueId },
      data,
    });

    revalidatePath(BASE_PATH);
    revalidatePath(`${BASE_PATH}/issue/current`);
    revalidatePath(`${BASE_PATH}/issue/archive`);
    revalidatePath(`${BASE_PATH}/issue/view/${issueId}`);
    return NextResponse.json({ issue });
  } catch (err) {
    console.error("[api/issues/[id] PATCH]", err);
    return NextResponse.json({ error: "Failed to update issue." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentSession();
    if (!session || !isManagerRole(session.role)) {
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }
    const { id } = await context.params;
    await prisma.issue.delete({ where: { id: Number(id) } });
    revalidatePath(`${BASE_PATH}/issue/archive`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/issues/[id] DELETE]", err);
    return NextResponse.json({ error: "Failed to delete issue." }, { status: 500 });
  }
}
