import crypto from "node:crypto";
import { prisma } from "./prisma";
import { hashPassword } from "./auth";
import { getJournalHomeUrl, sendPasswordResetEmail } from "./mailer";
import { logSecurityEvent } from "./security";

export const PASSWORD_RESET_TTL_MINUTES = 60;

export function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function verifyResetToken(rawToken: string): Promise<
  | { valid: true; tokenId: number; userId: string; username: string }
  | { valid: false; error: string }
> {
  const cleaned = rawToken.trim();
  if (cleaned.length < 32) {
    return { valid: false, error: "This password reset link is invalid." };
  }

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: sha256Hex(cleaned) },
    include: { user: { select: { id: true, username: true, isActive: true } } },
  });

  if (!record || record.usedAt || record.expiresAt <= new Date() || !record.user.isActive) {
    return { valid: false, error: "This password reset link is invalid or has expired." };
  }

  return {
    valid: true,
    tokenId: record.id,
    userId: record.user.id,
    username: record.user.username,
  };
}

export async function requestPasswordReset(opts: { email: string; ip: string }) {
  const user = await prisma.user.findUnique({
    where: { email: opts.email },
    select: { id: true, email: true, fullName: true, isActive: true },
  });

  if (!user || !user.isActive) {
    return { dispatched: false };
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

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

  const resetUrl = `${getJournalHomeUrl()}/login/resetPassword?token=${rawToken}`;
  await sendPasswordResetEmail({
    to: user.email,
    fullName: user.fullName,
    resetUrl,
    expiresMinutes: PASSWORD_RESET_TTL_MINUTES,
  });

  logSecurityEvent("PASSWORD_RESET_REQUESTED", {
    ip: opts.ip,
    userId: user.id,
  });

  return { dispatched: true };
}

export async function completePasswordReset(opts: {
  token: string;
  password: string;
  ip: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const verified = await verifyResetToken(opts.token);
  if (!verified.valid) {
    return { ok: false, error: verified.error };
  }

  const now = new Date();
  const newHash = hashPassword(opts.password);

  // Guard updateMany with usedAt: null so concurrent submissions cannot reuse the same single-use token
  const consumed = await prisma.$transaction(async (tx) => {
    const claim = await tx.passwordResetToken.updateMany({
      where: { id: verified.tokenId, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claim.count !== 1) {
      return false;
    }
    await tx.user.update({
      where: { id: verified.userId },
      data: { passwordHash: newHash },
    });
    return true;
  });

  if (!consumed) {
    return { ok: false, error: "This password reset link is invalid or has already been used." };
  }

  logSecurityEvent("PASSWORD_RESET_COMPLETED", {
    ip: opts.ip,
    userId: verified.userId,
    username: verified.username,
  });

  return { ok: true };
}
