import { jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "jip_session";

export type UserRole =
  | "ADMIN"
  | "JOURNAL_MANAGER"
  | "EDITOR_IN_CHIEF"
  | "MANAGING_EDITOR"
  | "SECTION_EDITOR"
  | "REVIEWER"
  | "AUTHOR"
  | "READER";

export interface SessionPayload {
  userId: string;
  email: string;
  username: string;
  fullName: string;
  role: UserRole;
}

export function isEditorialRole(role?: string | null): boolean {
  return [
    "ADMIN",
    "JOURNAL_MANAGER",
    "EDITOR_IN_CHIEF",
    "MANAGING_EDITOR",
    "SECTION_EDITOR",
  ].includes(role || "");
}

export function isManagerRole(role?: string | null): boolean {
  return ["ADMIN", "JOURNAL_MANAGER", "EDITOR_IN_CHIEF", "MANAGING_EDITOR"].includes(role || "");
}

export function isReviewerOrEditor(role?: string | null): boolean {
  return isEditorialRole(role) || role === "REVIEWER";
}

function getEdgeSecret(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    const devFallback = (globalThis as unknown as { __jipEphemeralKey?: string }).__jipEphemeralKey;
    return devFallback ? new TextEncoder().encode(devFallback) : null;
  }
  return new TextEncoder().encode(secret);
}

export async function verifySessionTokenEdge(token: string): Promise<SessionPayload | null> {
  try {
    const key = getEdgeSecret();
    if (!key) return null;
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    if (!payload.userId || !payload.email || !payload.role) return null;
    return {
      userId: String(payload.userId),
      email: String(payload.email),
      username: String(payload.username || payload.email),
      fullName: String(payload.fullName || payload.email),
      role: String(payload.role) as UserRole,
    };
  } catch {
    return null;
  }
}
