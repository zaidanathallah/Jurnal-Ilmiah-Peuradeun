import { NextRequest, NextResponse } from "next/server";
import {
  completePasswordReset,
  requestPasswordReset,
} from "@/lib/password-reset";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { lostPasswordRequestSchema, lostPasswordResetSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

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

    const res = await completePasswordReset({
      token: parsed.data.token,
      password: parsed.data.password,
      ip,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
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

  await requestPasswordReset({ email: parsedReq.data.email, ip });

  return NextResponse.json({
    message:
      "If an account matches that email address, an email has been sent with instructions on how to reset your password.",
  });
}
