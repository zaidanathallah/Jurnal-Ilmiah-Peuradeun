import path from "node:path";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import sanitizeHtml from "sanitize-html";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const DANGEROUS_EXTENSIONS = new Set([
  ".exe",
  ".dll",
  ".bat",
  ".cmd",
  ".sh",
  ".bash",
  ".ps1",
  ".php",
  ".phtml",
  ".phar",
  ".jsp",
  ".asp",
  ".aspx",
  ".cgi",
  ".pl",
  ".py",
  ".rb",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".html",
  ".htm",
  ".xhtml",
  ".svg",
  ".xml",
  ".vbs",
  ".msi",
]);

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __jipRateLimits?: Map<string, RateLimitBucket>;
};

function getRateLimitMap(): Map<string, RateLimitBucket> {
  if (!globalForRateLimit.__jipRateLimits) {
    globalForRateLimit.__jipRateLimits = new Map();
  }
  return globalForRateLimit.__jipRateLimits;
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function logSecurityEvent(
  event: string,
  details: Record<string, unknown> = {}
): void {
  const safeDetails: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(details)) {
    if (/pass|secret|token|cookie|auth/i.test(k)) continue;
    safeDetails[k] = v;
  }
  const entry = {
    ts: new Date().toISOString(),
    level: "SECURITY",
    event,
    ...safeDetails,
  };
  console.warn(`[SECURITY] ${JSON.stringify(entry)}`);
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const store = getRateLimitMap();
  const now = Date.now();

  if (store.size > 5000) {
    for (const [k, b] of store.entries()) {
      if (b.resetAt <= now) store.delete(k);
    }
  }

  const bucket = store.get(key);
  if (!bucket || bucket.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(maxRequests - 1, 0),
      retryAfterSec: Math.ceil(windowMs / 1000),
    };
  }

  bucket.count += 1;
  const retryAfterSec = Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1);
  if (bucket.count > maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec,
    };
  }

  return {
    allowed: true,
    remaining: Math.max(maxRequests - bucket.count, 0),
    retryAfterSec,
  };
}

export function enforceRateLimit(
  req: NextRequest,
  scope: string,
  maxRequests: number,
  windowMs: number,
  extraKey = ""
): NextResponse | null {
  const ip = getClientIp(req);
  const bucketKey = `${scope}:${ip}${extraKey ? `:${extraKey}` : ""}`;
  const res = checkRateLimit(bucketKey, maxRequests, windowMs);
  if (!res.allowed) {
    logSecurityEvent("RATE_LIMIT_EXCEEDED", {
      scope,
      ip,
      path: req.nextUrl.pathname,
      retryAfterSec: res.retryAfterSec,
    });
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(res.retryAfterSec),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }
  return null;
}

export function getAllowedOrigins(req: NextRequest): Set<string> {
  const allowed = new Set<string>();
  allowed.add(req.nextUrl.origin);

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

  const envUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (envUrl) {
    try {
      allowed.add(new URL(envUrl).origin);
    } catch {
      // ignore invalid URL
    }
  }
  return allowed;
}

export function verifyCsrfOrigin(req: NextRequest): NextResponse | null {
  const method = req.method.toUpperCase();
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    return null;
  }

  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite.toLowerCase() === "cross-site") {
    logSecurityEvent("CSRF_BLOCKED", {
      reason: "cross-site fetch metadata",
      ip: getClientIp(req),
      path: req.nextUrl.pathname,
      method,
    });
    return NextResponse.json({ error: "Cross-site mutation blocked (CSRF)." }, { status: 403 });
  }

  const allowed = getAllowedOrigins(req);
  const origin = req.headers.get("origin");
  if (origin) {
    if (!allowed.has(origin)) {
      logSecurityEvent("CSRF_BLOCKED", {
        reason: "origin mismatch",
        origin,
        ip: getClientIp(req),
        path: req.nextUrl.pathname,
        method,
      });
      return NextResponse.json({ error: "Invalid request origin (CSRF)." }, { status: 403 });
    }
    return null;
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowed.has(refOrigin)) {
        logSecurityEvent("CSRF_BLOCKED", {
          reason: "referer mismatch",
          refOrigin,
          ip: getClientIp(req),
          path: req.nextUrl.pathname,
          method,
        });
        return NextResponse.json({ error: "Invalid referer origin (CSRF)." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Malformed referer header." }, { status: 403 });
    }
  }

  return null;
}

export function isPdfMagicBytes(buf: Buffer | Uint8Array): boolean {
  // %PDF- (0x25 0x50 0x44 0x46 0x2D)
  return (
    buf.length >= 5 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  );
}

export function isZipMagicBytes(buf: Buffer | Uint8Array): boolean {
  // PK\x03\x04
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04
  );
}

export async function validateUploadedDocument(
  file: File,
  opts: { allowedKinds: Array<"PDF" | "DOCX">; maxBytes?: number }
): Promise<
  | { ok: true; buffer: Buffer; kind: "PDF" | "DOCX"; safeFileName: string }
  | { ok: false; error: string; status: number }
> {
  const maxBytes = opts.maxBytes ?? MAX_UPLOAD_BYTES;
  if (!file || file.size <= 0) {
    return { ok: false, error: "Uploaded file is empty.", status: 400 };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      status: 413,
    };
  }

  const rawName = (file.name || "").replace(/\0/g, "");
  const baseName = path.basename(rawName);
  if (!baseName || rawName.includes("..") || rawName.includes("/") || rawName.includes("\\")) {
    return { ok: false, error: "Invalid filename.", status: 400 };
  }

  const lowerName = baseName.toLowerCase();
  const ext = path.extname(lowerName);
  if (!ext || DANGEROUS_EXTENSIONS.has(ext)) {
    return { ok: false, error: `Disallowed file extension: ${ext || "none"}.`, status: 400 };
  }

  // Reject embedded dangerous double extensions like payload.php.pdf or shell.exe.pdf
  const nameSegments = lowerName.split(".");
  if (nameSegments.length > 2) {
    for (const seg of nameSegments.slice(0, -1)) {
      if (DANGEROUS_EXTENSIONS.has(`.${seg}`)) {
        return { ok: false, error: "Suspicious multi-extension filename rejected.", status: 400 };
      }
    }
  }

  const mime = (file.type || "").toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  // Reject executable / HTML / script headers regardless of filename
  const headAscii = buffer.subarray(0, 64).toString("utf8").trimStart().toLowerCase();
  const isExeMz = buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a;
  const isElf =
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46;
  if (
    isExeMz ||
    isElf ||
    headAscii.startsWith("<?php") ||
    headAscii.startsWith("<script") ||
    headAscii.startsWith("<!doctype html") ||
    headAscii.startsWith("<html") ||
    headAscii.startsWith("<svg") ||
    headAscii.startsWith("#!/")
  ) {
    return { ok: false, error: "Executable or active script content rejected.", status: 400 };
  }

  if (ext === ".pdf" && opts.allowedKinds.includes("PDF")) {
    const allowedPdfMimes = new Set(["", "application/pdf", "application/x-pdf", "application/octet-stream"]);
    if (!allowedPdfMimes.has(mime)) {
      return { ok: false, error: "Invalid MIME type for PDF file.", status: 400 };
    }
    if (!isPdfMagicBytes(buffer)) {
      return {
        ok: false,
        error: "File content does not match PDF magic bytes (%PDF-).",
        status: 400,
      };
    }
    const safeFileName = baseName.replace(/[^a-zA-Z0-9._-]/g, "_");
    return { ok: true, buffer, kind: "PDF", safeFileName };
  }

  if (ext === ".docx" && opts.allowedKinds.includes("DOCX")) {
    const allowedDocxMimes = new Set([
      "",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/zip",
      "application/octet-stream",
    ]);
    if (!allowedDocxMimes.has(mime)) {
      return { ok: false, error: "Invalid MIME type for DOCX file.", status: 400 };
    }
    if (!isZipMagicBytes(buffer)) {
      return {
        ok: false,
        error: "File content does not match DOCX/OOXML archive signature.",
        status: 400,
      };
    }
    const safeFileName = baseName.replace(/[^a-zA-Z0-9._-]/g, "_");
    return { ok: true, buffer, kind: "DOCX", safeFileName };
  }

  return {
    ok: false,
    error: `Only ${opts.allowedKinds.join(" / ")} documents are accepted.`,
    status: 400,
  };
}

export function sanitizeEditorialHtml(rawHtml: string): string {
  return sanitizeHtml(rawHtml, {
    allowedTags: [
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "p",
      "div",
      "span",
      "br",
      "hr",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "sub",
      "sup",
      "blockquote",
      "ul",
      "ol",
      "li",
      "a",
      "img",
      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "th",
      "td",
      "nav",
      "section",
      "article",
      "header",
      "details",
      "summary",
      "figure",
      "figcaption",
      "small",
      "code",
      "pre",
    ],
    allowedAttributes: {
      "*": ["class", "id", "role", "aria-label", "aria-hidden", "aria-current"],
      a: ["href", "target", "rel", "title"],
      img: ["src", "alt", "width", "height", "title"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan", "scope"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https", "data"],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.target === "_blank") {
          return {
            tagName,
            attribs: { ...attribs, rel: "noopener noreferrer" },
          };
        }
        return { tagName, attribs };
      },
    },
  });
}

export function parseSafeDate(raw: unknown): Date | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function safeApiError(
  tag: string,
  err: unknown,
  publicMessage: string,
  status = 500
): NextResponse {
  const errSummary = err instanceof Error ? err.message : "Unknown internal error";
  if (process.env.NODE_ENV !== "production" && err instanceof Error) {
    console.error(`[${tag}]`, errSummary, err.stack);
  } else {
    logSecurityEvent("API_ERROR", { tag, status, detail: errSummary });
  }
  return NextResponse.json({ error: publicMessage }, { status });
}
