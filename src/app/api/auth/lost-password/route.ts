import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { getJournalHomeUrl, sendPasswordResetEmail } from "@/lib/mailer";
import { checkRateLimit, getClientIp, logSecurityEvent } from "@/lib/security";
import { lostPasswordRequestSchema, lostPasswordResetSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

const TOKEN_TTL_MINUTES = 20;

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`auth:lostpw:${ip}`, 8, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many password reset requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (typeof body?.token === "string" && body.token.trim().length > 0) {
    const parsed = lostPasswordResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset payload." },
        { status: 400 }
      );
    }

    const tokenHash = sha256Hex(parsed.data.token);
    const now = new Date();

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, isActive: true, username: true } } },
    });

    if (!record || record.usedAt || record.expiresAt <= now || !record.user.isActive) {
      return NextResponse.json(
        { error: "This password reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    const newHash = hashPassword(parsed.data.password);
    await prisma.$transaction([
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: now },
      }),
      prisma.user.update({
        where: { id: record.user.id },
        data: { passwordHash: newHash },
      }),
    ]);

    logSecurityEvent("PASSWORD_RESET_COMPLETED", {
      ip,
      userId: record.user.id,
      username: record.user.username,
    });

    return NextResponse.json({
      message: "Your password has been updated successfully. You may now log in.",
    });
  }

  const parsedReq = lostPasswordRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json(
      { error: parsedReq.error.issues[0]?.message || "Valid email is required." },
      { status: 400 }
    );
  }

  const email = parsedReq.data.email;
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, fullName: true, isActive: true },
  });

  if (user && user.isActive) {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + TOKEN_TTL_MINUTES * 60 * 1000);

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    const resetUrl = `${getJournalHomeUrl()}/login/lostPassword?token=${rawToken}`;
    await sendPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      resetUrl,
      expiresMinutes: TOKEN_TTL_MINUTES,
    });

    logSecurityEvent("PASSWORD_RESET_REQUESTED", {
      ip,
      userId: user.id,
    });
  }

  return NextResponse.json({
    message:
      "If an account matches that email address, an email has been sent with instructions on how to reset your password.",
  });
}
