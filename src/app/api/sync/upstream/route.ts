import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { runUpstreamSync } from "@/lib/upstream-sync";
import { safeApiError, verifyCsrfOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function timingSafeMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hasValidSyncSecret(req: NextRequest): boolean {
  const secret = (process.env.SYNC_SECRET || "").trim();
  if (!secret || secret.length < 16) return false;
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const querySecret = (req.nextUrl.searchParams.get("secret") || "").trim();
  return timingSafeMatch(bearer, secret) || timingSafeMatch(querySecret, secret);
}

async function handleSyncRequest(req: NextRequest) {
  try {
    const tokenOk = hasValidSyncSecret(req);
    if (!tokenOk) {
      if (req.method === "POST") {
        const csrfBlocked = verifyCsrfOrigin(req);
        if (csrfBlocked) return csrfBlocked;
      }
      const session = await getCurrentSession();
      if (!session) {
        return NextResponse.json({ error: "Authentication or valid SYNC_SECRET required." }, { status: 401 });
      }
      if (!isEditorialRole(session.role)) {
        return NextResponse.json({ error: "Editorial privileges required." }, { status: 403 });
      }
    }

    const modeParam = (req.nextUrl.searchParams.get("mode") || "incremental").toLowerCase();
    const mode: "INCREMENTAL" | "FULL" = modeParam === "full" ? "FULL" : "INCREMENTAL";

    const result = await runUpstreamSync(mode);
    if (result.busy) {
      return NextResponse.json(result, { status: 409 });
    }
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (err) {
    return safeApiError("api/sync/upstream", err, "Failed to execute upstream sync.", 500);
  }
}

export async function GET(req: NextRequest) {
  return handleSyncRequest(req);
}

export async function POST(req: NextRequest) {
  return handleSyncRequest(req);
}
