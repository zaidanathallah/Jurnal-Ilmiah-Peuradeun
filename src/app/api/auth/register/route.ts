import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  hashPassword,
  signSessionToken,
} from "@/lib/auth";
import { OJS_COUNTRIES } from "@/lib/ojs-countries";
import { sendRegistrationConfirmationEmail } from "@/lib/mailer";
import { checkRateLimit, getClientIp, logSecurityEvent } from "@/lib/security";
import { registerSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`auth:register:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const fullName = [d.givenName, d.familyName].filter(Boolean).join(" ").trim();
  const matchedCountry =
    OJS_COUNTRIES.find(
      (c) =>
        c.code.toLowerCase() === d.country.toLowerCase() ||
        c.name.toLowerCase() === d.country.toLowerCase()
    )?.name || d.country;

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: d.email }, { username: d.username }],
    },
    select: { email: true, username: true },
  });

  if (existing) {
    const conflictMsg =
      existing.email === d.email
        ? "The selected email address is already in use by another user."
        : "The selected username is already in use by another user.";
    return NextResponse.json({ error: conflictMsg }, { status: 409 });
  }

  const passwordHash = hashPassword(d.password);
  const created = await prisma.user.create({
    data: {
      email: d.email,
      username: d.username,
      passwordHash,
      fullName,
      givenName: d.givenName,
      familyName: d.familyName || null,
      affiliation: d.affiliation,
      country: matchedCountry,
      emailConsent: Boolean(d.emailConsent),
      role: "AUTHOR",
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      role: true,
    },
  });

  const token = await signSessionToken({
    userId: created.id,
    email: created.email,
    username: created.username,
    fullName: created.fullName,
    role: "AUTHOR",
  });

  logSecurityEvent("USER_REGISTERED", {
    ip,
    userId: created.id,
    username: created.username,
  });

  try {
    await sendRegistrationConfirmationEmail({
      to: created.email,
      fullName: created.fullName,
      username: created.username,
    });
  } catch (err) {
    console.error("[register] non-fatal welcome email error:", err);
  }

  const res = NextResponse.json({ user: created }, { status: 201 });
  res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(req));
  return res;
}
