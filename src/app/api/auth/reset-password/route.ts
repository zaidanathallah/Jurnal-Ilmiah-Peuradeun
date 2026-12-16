import { NextRequest, NextResponse } from "next/server";
import { completePasswordReset, verifyResetToken } from "@/lib/password-reset";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { lostPasswordResetSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`auth:resetpw:get:${ip}`, 20, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { valid: false, error: "Too many verification attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const token = req.nextUrl.searchParams.get("token") || "";
  if (!token.trim()) {
    return NextResponse.json(
      { valid: false, error: "Missing password reset token." },
      { status: 400 }
    );
  }

  const check = await verifyResetToken(token);
  if (!check.valid) {
    return NextResponse.json({ valid: false, error: check.error }, { status: 400 });
  }

  return NextResponse.json({ valid: true, username: check.username });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`auth:resetpw:post:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many password reset attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = lostPasswordResetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid reset payload." },
      { status: 400 }
    );
  }

  const result = await completePasswordReset({
    token: parsed.data.token,
    password: parsed.data.password,
    ip,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    message: "Your password has been updated successfully. You may now log in.",
  });
}
