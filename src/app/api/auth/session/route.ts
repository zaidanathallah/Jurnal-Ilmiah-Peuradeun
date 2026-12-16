import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getCurrentSession,
  getSessionCookieOptions,
} from "@/lib/auth";
import { verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const session = await getCurrentSession();
  return NextResponse.json({ user: session });
}

export async function POST(req: NextRequest) {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) return csrfBlocked;

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(req, true));
  return res;
}
