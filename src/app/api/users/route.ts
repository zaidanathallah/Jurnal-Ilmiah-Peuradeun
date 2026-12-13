import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole, isManagerRole } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session || !isEditorialRole(session.role)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        affiliation: true,
        country: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ users });
  } catch (err) {
    console.error("[api/users GET]", err);
    return NextResponse.json({ error: "Failed to fetch users." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session || !isManagerRole(session.role)) {
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }
    const body = await req.json();
    const userId = String(body.userId || "");
    const role = body.role ? String(body.role) : undefined;
    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : undefined;
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(role ? { role } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });
    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("[api/users PATCH]", err);
    return NextResponse.json({ error: "Failed to update user." }, { status: 500 });
  }
}
