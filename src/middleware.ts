import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  isEditorialRole,
  isManagerRole,
  verifySessionTokenEdge,
} from "@/lib/session-edge";

const BASE_PATH = "/index.php/jipeuradeun";

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com",
  "frame-src 'self' blob: https://www.googletagmanager.com",
  "worker-src 'self' blob:",
  "object-src 'self' blob:",
  "connect-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://analytics.google.com https://*.google-analytics.com https://*.analytics.google.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function isLocalHost(host: string | null): boolean {
  if (!host) return true;
  const bare = host.split(":")[0]?.toLowerCase() || "";
  return bare === "localhost" || bare === "127.0.0.1" || bare === "::1";
}

function getAllowedApiOrigins(req: NextRequest): Set<string> {
  const allowed = new Set<string>([req.nextUrl.origin]);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto") ||
    req.nextUrl.protocol.replace(":", "") ||
    "http";
  if (host) {
    allowed.add(`${proto}://${host}`);
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  const siteUrl = process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) {
    try {
      allowed.add(new URL(siteUrl).origin);
    } catch {
      // ignore invalid URL
    }
  }
  return allowed;
}

function applySecurityHeaders(req: NextRequest, res: NextResponse): NextResponse {
  res.headers.set("Content-Security-Policy", CSP_DIRECTIVES);
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.headers.set("X-XSS-Protection", "0");

  const reqPath = req.nextUrl.pathname;
  if (reqPath.startsWith("/api/") || reqPath.startsWith(BASE_PATH)) {
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.headers.set("Pragma", "no-cache");
    res.headers.set("Expires", "0");
  }

  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";
  if (process.env.NODE_ENV === "production" || isHttps) {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hostHeader = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const forwardedProto = req.headers.get("x-forwarded-proto");

  // 1. Block access to hidden dotfiles, repo metadata, SQL/DB dumps, and backup artifacts
  if (
    /^\/(\.env|\.git|\.svn|\.hg|\.DS_Store)/i.test(pathname) ||
    /\/\.(env|git)/i.test(pathname) ||
    /\.(db|sqlite|sqlite3|sql|bak|old|orig|swp|pem|key)$/i.test(pathname)
  ) {
    return applySecurityHeaders(
      req,
      NextResponse.json({ error: "Not found" }, { status: 404 })
    );
  }

  // 2. Mandatory HTTPS redirect in production behind reverse proxy or explicit ENFORCE_HTTPS
  if (
    process.env.NODE_ENV === "production" &&
    (process.env.ENFORCE_HTTPS === "true" ||
      (forwardedProto === "http" && !isLocalHost(hostHeader)))
  ) {
    if (forwardedProto !== "https" && req.nextUrl.protocol !== "https:") {
      const httpsUrl = new URL(req.url);
      httpsUrl.protocol = "https:";
      return NextResponse.redirect(httpsUrl, 308);
    }
  }

  // 3. Strict CORS handling on /api/* routes (no wildcard *)
  if (pathname.startsWith("/api/")) {
    const reqOrigin = req.headers.get("origin");
    const allowed = getAllowedApiOrigins(req);

    if (reqOrigin && !allowed.has(reqOrigin)) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Cross-origin API access forbidden." }, { status: 403 })
      );
    }

    if (req.method === "OPTIONS") {
      const preflight = new NextResponse(null, { status: 204 });
      if (reqOrigin && allowed.has(reqOrigin)) {
        preflight.headers.set("Access-Control-Allow-Origin", reqOrigin);
        preflight.headers.set("Access-Control-Allow-Credentials", "true");
        preflight.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
        preflight.headers.set("Access-Control-Allow-Headers", "Content-Type");
        preflight.headers.set("Vary", "Origin");
      }
      return applySecurityHeaders(req, preflight);
    }
  }

  // 4. Edge-level RBAC verification for protected OJS pages and editorial/admin APIs
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionTokenEdge(token) : null;

  if (pathname.startsWith(`${BASE_PATH}/manageIssues`)) {
    if (!session) {
      const loginUrl = new URL(`${BASE_PATH}/login`, req.url);
      loginUrl.searchParams.set("next", pathname);
      return applySecurityHeaders(req, NextResponse.redirect(loginUrl));
    }
    if (!isManagerRole(session.role)) {
      return applySecurityHeaders(
        req,
        NextResponse.redirect(new URL(`${BASE_PATH}/submissions`, req.url))
      );
    }
  }

  if (pathname.startsWith(`${BASE_PATH}/submissions`)) {
    if (!session) {
      const loginUrl = new URL(`${BASE_PATH}/login`, req.url);
      loginUrl.searchParams.set("next", pathname);
      return applySecurityHeaders(req, NextResponse.redirect(loginUrl));
    }
  }

  if (
    pathname.startsWith("/api/emails/") ||
    pathname.startsWith("/api/email/") ||
    pathname === "/api/sync/logs" ||
    pathname.startsWith("/api/sync/logs/") ||
    pathname === "/api/sync/status" ||
    pathname === "/api/sync/clear-cache"
  ) {
    if (!session) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Authentication required." }, { status: 401 })
      );
    }
    if (!isEditorialRole(session.role)) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Editorial privileges required." }, { status: 403 })
      );
    }
  }

  if (pathname.startsWith("/api/users")) {
    if (!session) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Authentication required." }, { status: 401 })
      );
    }
    const allowedRole =
      req.method === "GET" ? isEditorialRole(session.role) : isManagerRole(session.role);
    if (!allowedRole) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Insufficient role permissions." }, { status: 403 })
      );
    }
  }

  if (/^\/api\/articles\/\d+\/publish$/.test(pathname)) {
    if (!session) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Authentication required." }, { status: 401 })
      );
    }
    if (!isEditorialRole(session.role)) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Editorial privileges required." }, { status: 403 })
      );
    }
  }

  if (pathname.startsWith("/api/uploads")) {
    if (!session) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Authentication required." }, { status: 401 })
      );
    }
    if (!isEditorialRole(session.role)) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Editorial privileges required." }, { status: 403 })
      );
    }
  }

  if (pathname.startsWith("/api/issues") && req.method !== "GET") {
    if (!session) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Authentication required." }, { status: 401 })
      );
    }
    if (!isManagerRole(session.role)) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Manager privileges required." }, { status: 403 })
      );
    }
  }

  if (
    (pathname.startsWith("/api/articles") && req.method !== "GET") ||
    (pathname.startsWith("/api/issues") && req.method !== "GET") ||
    pathname.startsWith("/api/uploads") ||
    pathname.startsWith("/api/reviews")
  ) {
    if (!session) {
      return applySecurityHeaders(
        req,
        NextResponse.json({ error: "Authentication required." }, { status: 401 })
      );
    }
    const cl = Number(req.headers.get("content-length") || "0");
    if (cl > 11 * 1024 * 1024) {
      return applySecurityHeaders(
        req,
        NextResponse.json(
          { error: "Upload exceeds maximum allowed size (10 MB)." },
          { status: 413 }
        )
      );
    }
  }

  const res = NextResponse.next();
  if (pathname.startsWith("/api/")) {
    const reqOrigin = req.headers.get("origin");
    const allowed = getAllowedApiOrigins(req);
    if (reqOrigin && allowed.has(reqOrigin)) {
      res.headers.set("Access-Control-Allow-Origin", reqOrigin);
      res.headers.set("Access-Control-Allow-Credentials", "true");
      res.headers.set("Vary", "Origin");
    }
  }
  return applySecurityHeaders(req, res);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
