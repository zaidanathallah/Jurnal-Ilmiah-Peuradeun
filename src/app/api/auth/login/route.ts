import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import {
  enforceRateLimit,
  getClientIp,
  logSecurityEvent,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { loginSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const rateBlocked = enforceRateLimit(req, "auth:login", 8, 60_000);
    if (rateBlocked) return rateBlocked;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = loginSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Email/username and password are required." },
        { status: 400 }
      );
    }

    const identifier = (parsed.data.email || parsed.data.username || "").toLowerCase();
    const password = parsed.data.password;

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });

    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      logSecurityEvent("LOGIN_FAILED", {
        ip: getClientIp(req),
        identifier,
        reason: !user ? "unknown_user" : !user.isActive ? "inactive_account" : "bad_password",
      });
      return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
    }

    logSecurityEvent("LOGIN_SUCCESS", {
      ip: getClientIp(req),
      userId: user.id,
      role: user.role,
    });

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      role: user.role as never,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        affiliation: user.affiliation,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(req));

    return res;
  } catch (err) {
    return safeApiError("auth/login", err, "Authentication failed.", 500);
  }
}
