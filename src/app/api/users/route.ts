import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, isEditorialRole, isManagerRole } from "@/lib/auth";
import {
  getClientIp,
  logSecurityEvent,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { userPatchSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      logSecurityEvent("UNAUTHORIZED_ACCESS", {
        ip: getClientIp(req),
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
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
    return safeApiError("api/users GET", err, "Failed to fetch users.", 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!isManagerRole(session.role)) {
      logSecurityEvent("FORBIDDEN_ACCESS", {
        ip: getClientIp(req),
        userId: session.userId,
        role: session.role,
        path: req.nextUrl.pathname,
      });
      return NextResponse.json({ error: "Manager privileges required." }, { status: 403 });
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = userPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user update payload." },
        { status: 400 }
      );
    }

    const { userId, role, isActive } = parsed.data;
    if (userId === session.userId && isActive === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own active session account." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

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

    logSecurityEvent("ADMIN_USER_UPDATED", {
      ip: getClientIp(req),
      actorId: session.userId,
      targetUserId: userId,
      newRole: updated.role,
      isActive: updated.isActive,
    });

    revalidatePath("/", "layout");
    return NextResponse.json({ user: updated });
  } catch (err) {
    return safeApiError("api/users PATCH", err, "Failed to update user.", 500);
  }
}
