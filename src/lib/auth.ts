import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import {
  SESSION_COOKIE_NAME,
  isEditorialRole,
  isManagerRole,
  isReviewerOrEditor,
  type SessionPayload,
  type UserRole,
} from "./session-edge";

export {
  SESSION_COOKIE_NAME,
  isEditorialRole,
  isManagerRole,
  isReviewerOrEditor,
  type SessionPayload,
  type UserRole,
};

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

export function getSessionCookieOptions(req?: NextRequest, clear = false) {
  const isHttps =
    req?.nextUrl.protocol === "https:" ||
    req?.headers.get("x-forwarded-proto") === "https";
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: clear ? 0 : 60 * 60 * 24 * 7,
    secure: Boolean(isHttps || process.env.NODE_ENV === "production"),
  };
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 12);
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
    const { payload } = await jwtVerify(token, getAuthSecret(), { algorithms: ["HS256"] });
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
