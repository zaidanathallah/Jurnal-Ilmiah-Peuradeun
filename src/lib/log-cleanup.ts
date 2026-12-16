import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession, isEditorialRole } from "@/lib/auth";
import { getPublicSmtpSummary } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import {
  getClientIp,
  logSecurityEvent,
  safeApiError,
  verifyCsrfOrigin,
} from "@/lib/security";

const LOCK_STALE_MS = 15 * 60 * 1000;

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
} as const;

export function jsonNoStore(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", NO_STORE_HEADERS["Cache-Control"]);
  headers.set("Pragma", NO_STORE_HEADERS.Pragma);
  headers.set("Expires", NO_STORE_HEADERS.Expires);
  return NextResponse.json(data, { ...init, headers });
}

async function requireEditorialMutation(req: NextRequest) {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) return { errorRes: csrfBlocked, session: null };

  const session = await getCurrentSession();
  if (!session) {
    return {
      errorRes: jsonNoStore({ error: "Authentication required." }, { status: 401 }),
      session: null,
    };
  }
  if (!isEditorialRole(session.role)) {
    logSecurityEvent("FORBIDDEN_ACCESS", {
      ip: getClientIp(req),
      userId: session.userId,
      role: session.role,
      path: req.nextUrl.pathname,
    });
    return {
      errorRes: jsonNoStore({ error: "Editorial or Admin privileges required." }, { status: 403 }),
      session: null,
    };
  }
  return { errorRes: null, session };
}

export async function handleGetEmailLogs(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return jsonNoStore({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      return jsonNoStore({ error: "Editorial privileges required." }, { status: 403 });
    }

    const limitParam = Number(req.nextUrl.searchParams.get("limit") || "60");
    const take = Number.isInteger(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 60;

    const [logs, totalCount] = await Promise.all([
      prisma.emailLog.findMany({
        orderBy: [{ sentAt: "desc" }, { id: "desc" }],
        take,
      }),
      prisma.emailLog.count(),
    ]);

    return jsonNoStore({
      smtp: getPublicSmtpSummary(),
      totalCount,
      logs,
    });
  } catch (err) {
    return safeApiError("api/email/logs GET", err, "Failed to load email logs.", 500);
  }
}

export async function handleDeleteSingleEmailLog(req: NextRequest, idRaw: string) {
  try {
    const { errorRes, session } = await requireEditorialMutation(req);
    if (errorRes || !session) return errorRes!;

    const logId = Number(idRaw);
    if (!Number.isInteger(logId) || logId <= 0) {
      return jsonNoStore({ error: "Invalid email log ID." }, { status: 400 });
    }

    const existing = await prisma.emailLog.findUnique({ where: { id: logId } });
    if (!existing) {
      return jsonNoStore({ error: "Email log not found." }, { status: 404 });
    }

    await prisma.emailLog.delete({ where: { id: logId } });
    logSecurityEvent("EMAIL_LOG_DELETED", {
      ip: getClientIp(req),
      actorId: session.userId,
      logId,
    });
    revalidatePath("/", "layout");
    return jsonNoStore({ ok: true, deletedId: logId });
  } catch (err) {
    return safeApiError("api/email/logs/[id] DELETE", err, "Failed to delete email log.", 500);
  }
}

export async function handleDeleteAllEmailLogs(req: NextRequest) {
  try {
    const { errorRes, session } = await requireEditorialMutation(req);
    if (errorRes || !session) return errorRes!;

    const statusFilter = (req.nextUrl.searchParams.get("status") || "").trim().toUpperCase();
    const res = await prisma.emailLog.deleteMany({
      where: statusFilter ? { status: statusFilter } : undefined,
    });

    logSecurityEvent("EMAIL_LOGS_CLEARED", {
      ip: getClientIp(req),
      actorId: session.userId,
      deletedCount: res.count,
      statusFilter: statusFilter || "ALL",
    });
    revalidatePath("/", "layout");
    return jsonNoStore({ ok: true, deletedCount: res.count });
  } catch (err) {
    return safeApiError("api/email/logs DELETE", err, "Failed to delete email logs.", 500);
  }
}

export async function handleGetSyncLogs(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return jsonNoStore({ error: "Authentication required." }, { status: 401 });
    }
    if (!isEditorialRole(session.role)) {
      return jsonNoStore({ error: "Editorial privileges required." }, { status: 403 });
    }

    const limitParam = Number(req.nextUrl.searchParams.get("limit") || "50");
    const take = Number.isInteger(limitParam) ? Math.min(Math.max(limitParam, 1), 300) : 50;
    const logs = await prisma.syncLog.findMany({
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      take,
    });
    return jsonNoStore({ logs });
  } catch (err) {
    return safeApiError("api/sync/logs GET", err, "Failed to load sync logs.", 500);
  }
}

export async function handleDeleteSingleSyncLog(req: NextRequest, idRaw: string) {
  try {
    const { errorRes, session } = await requireEditorialMutation(req);
    if (errorRes || !session) return errorRes!;

    const logId = Number(idRaw);
    if (!Number.isInteger(logId) || logId <= 0) {
      return jsonNoStore({ error: "Invalid sync log ID." }, { status: 400 });
    }

    const existing = await prisma.syncLog.findUnique({ where: { id: logId } });
    if (!existing) {
      return jsonNoStore({ error: "Sync log not found." }, { status: 404 });
    }

    if (
      existing.status === "RUNNING" &&
      Date.now() - new Date(existing.startedAt).getTime() < LOCK_STALE_MS
    ) {
      return jsonNoStore(
        { error: "Cannot delete an active RUNNING sync job (< 15 minutes old)." },
        { status: 409 }
      );
    }

    await prisma.syncLog.delete({ where: { id: logId } });
    logSecurityEvent("SYNC_LOG_DELETED", {
      ip: getClientIp(req),
      actorId: session.userId,
      logId,
    });
    revalidatePath("/", "layout");
    return jsonNoStore({ ok: true, deletedId: logId });
  } catch (err) {
    return safeApiError("api/sync/logs/[id] DELETE", err, "Failed to delete sync log.", 500);
  }
}

export async function handleDeleteAllSyncLogs(req: NextRequest) {
  try {
    const { errorRes, session } = await requireEditorialMutation(req);
    if (errorRes || !session) return errorRes!;

    const includeStuck = req.nextUrl.searchParams.get("includeStuck") === "true";
    const statusFilter = (req.nextUrl.searchParams.get("status") || "").trim().toUpperCase();
    const staleCutoff = new Date(Date.now() - LOCK_STALE_MS);

    let whereClause: Record<string, unknown>;
    if (statusFilter && statusFilter !== "RUNNING") {
      whereClause = { status: statusFilter };
    } else if (includeStuck) {
      whereClause = {
        OR: [
          { status: { not: "RUNNING" } },
          { AND: [{ status: "RUNNING" }, { startedAt: { lt: staleCutoff } }] },
        ],
      };
    } else {
      whereClause = { status: { not: "RUNNING" } };
    }

    const res = await prisma.syncLog.deleteMany({ where: whereClause });
    logSecurityEvent("SYNC_LOGS_CLEARED", {
      ip: getClientIp(req),
      actorId: session.userId,
      deletedCount: res.count,
      includeStuck,
      statusFilter: statusFilter || "ALL_NON_ACTIVE",
    });
    revalidatePath("/", "layout");
    return jsonNoStore({ ok: true, deletedCount: res.count });
  } catch (err) {
    return safeApiError("api/sync/logs DELETE", err, "Failed to clear sync logs.", 500);
  }
}
