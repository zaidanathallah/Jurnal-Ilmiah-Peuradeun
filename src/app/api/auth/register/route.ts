import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  hashPassword,
  signSessionToken,
} from "@/lib/auth";
import {
  enforceRateLimit,
  getClientIp,
  logSecurityEvent,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";
import { registerSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const csrfBlocked = verifyCsrfOrigin(req);
    if (csrfBlocked) return csrfBlocked;

    const rateBlocked = enforceRateLimit(req, "auth:register", 5, 60_000);
    if (rateBlocked) return rateBlocked;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = registerSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration fields." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const derivedUsername =
      (data.username || data.email.split("@")[0] || "user")
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "_")
        .slice(0, 50) || `user_${Date.now()}`;

    // Public registration never directly assigns privileged roles (REVIEWER volunteer starts as AUTHOR + pending application)
    const assignedRole = data.role === "READER" ? "READER" : "AUTHOR";

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: data.email }, { username: derivedUsername }] },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email or username already exists." },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        username: derivedUsername,
        passwordHash: hashPassword(data.password),
        affiliation: data.affiliation || null,
        country: data.country,
        orcid: data.orcid || null,
        role: assignedRole,
      },
    });

    if (data.role === "REVIEWER") {
      await prisma.reviewerApplication.create({
        data: {
          fullName: data.fullName,
          email: data.email,
          affiliation: data.affiliation || "Independent Researcher",
          country: data.country,
          orcid: data.orcid || null,
          expertise: "General Social Sciences",
          bio: "Submitted via user registration reviewer volunteer option.",
          status: "PENDING",
        },
      });
    }

    logSecurityEvent("USER_REGISTERED", {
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

    const res = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
        },
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(req));

    return res;
  } catch (err) {
    return safeApiError("auth/register", err, "Registration failed.", 500);
  }
}
