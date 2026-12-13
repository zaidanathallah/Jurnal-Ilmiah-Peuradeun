import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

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

const globalForAuth = globalThis as unknown as { __jipEphemeralKey?: string };

function getAuthSecret(): Uint8Array {
  let secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET environment variable must be set in production.");
    }
    if (!globalForAuth.__jipEphemeralKey) {
      globalForAuth.__jipEphemeralKey = crypto.randomBytes(32).toString("hex");
    }
    secret = globalForAuth.__jipEphemeralKey;
  }
  return new TextEncoder().encode(secret);
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getAuthSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSecret());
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

export async function getCurrentSession(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    const verified = await verifySessionToken(token);
    if (!verified) return null;
    const dbUser = await prisma.user.findUnique({
      where: { id: verified.userId },
      select: { id: true, email: true, username: true, fullName: true, role: true, isActive: true },
    });
    if (!dbUser || !dbUser.isActive) return null;
    return {
      userId: dbUser.id,
      email: dbUser.email,
      username: dbUser.username,
      fullName: dbUser.fullName,
      role: dbUser.role as UserRole,
    };
  } catch {
    return null;
  }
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
