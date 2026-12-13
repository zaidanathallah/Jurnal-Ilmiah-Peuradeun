import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, hashPassword, signSessionToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || email.split("@")[0] || "").trim().toLowerCase();
    const password = String(body.password || "");
    const affiliation = String(body.affiliation || "").trim() || null;
    const country = String(body.country || "Indonesia").trim();
    const orcid = String(body.orcid || "").trim() || null;
    const requestedRole = String(body.role || "AUTHOR").toUpperCase();
    const role = ["AUTHOR", "REVIEWER", "READER"].includes(requestedRole) ? requestedRole : "AUTHOR";

    if (!fullName || !email || !password || password.length < 6) {
      return NextResponse.json(
        { error: "Full name, valid email, and password (min 6 chars) are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    if (existing) {
      return NextResponse.json({ error: "An account with this email or username already exists." }, { status: 409 });
    }

    const user = await prisma.user.create({
      data: {
        fullName,
        email,
        username,
        passwordHash: hashPassword(password),
        affiliation,
        country,
        orcid,
        role,
      },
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

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production",
    });

    return res;
  } catch (err) {
    console.error("[auth/register]", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
