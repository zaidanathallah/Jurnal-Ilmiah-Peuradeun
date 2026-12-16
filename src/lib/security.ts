import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import sanitizeHtml from "sanitize-html";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // Strict 10 MB cap for <= 1 GB RAM hosting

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

function hasActiveScriptHeader(headBuf: Buffer): boolean {
  const headAscii = headBuf.subarray(0, 64).toString("utf8").trimStart().toLowerCase();
  const isExeMz = headBuf.length >= 2 && headBuf[0] === 0x4d && headBuf[1] === 0x5a;
  const isElf =
    headBuf.length >= 4 &&
    headBuf[0] === 0x7f &&
    headBuf[1] === 0x45 &&
    headBuf[2] === 0x4c &&
    headBuf[3] === 0x46;
  return (
    isExeMz ||
    isElf ||
    headAscii.startsWith("<?php") ||
    headAscii.startsWith("<script") ||
    headAscii.startsWith("<!doctype html") ||
    headAscii.startsWith("<html") ||
    headAscii.startsWith("<svg") ||
    headAscii.startsWith("#!/")
  );
}

export function isImageMagicBytes(buf: Buffer | Uint8Array): "jpg" | "png" | "webp" | "gif" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return "gif";
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

function validateFilenameMeta(rawNameRaw: string): { safeFileName: string; ext: string } | { error: string } {
  const rawName = (rawNameRaw || "").replace(/\0/g, "");
  const baseName = path.basename(rawName);
  if (!baseName || rawName.includes("..") || rawName.includes("/") || rawName.includes("\\")) {
    return { error: "Invalid filename." };
  }
  const lowerName = baseName.toLowerCase();
  const ext = path.extname(lowerName);
  if (!ext || DANGEROUS_EXTENSIONS.has(ext)) {
    return { error: `Disallowed file extension: ${ext || "none"}.` };
  }
  const nameSegments = lowerName.split(".");
  if (nameSegments.length > 2) {
    for (const seg of nameSegments.slice(0, -1)) {
      if (DANGEROUS_EXTENSIONS.has(`.${seg}`)) {
        return { error: "Suspicious multi-extension filename rejected." };
      }
    }
  }
  return {
    safeFileName: baseName.replace(/[^a-zA-Z0-9._-]/g, "_"),
    ext,
  };
}

/**
 * Streams an uploaded Web File directly to a temporary file on disk using ReadableStream,
 * verifying dangerous headers/magic bytes on the first chunk without holding the entire upload in RAM.
 */
async function streamUploadedFileToTemp(
  file: File,
  maxBytes: number,
  verifyHeader: (headBuf: Buffer) => string | null
): Promise<
  | { ok: true; tmpPath: string; totalBytes: number }
  | { ok: false; error: string; status: number }
> {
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

  const tmpPath = path.join(
    os.tmpdir(),
    `jip-up-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}.tmp`
  );
  const reader = file.stream().getReader();
  const ws = fs.createWriteStream(tmpPath);
  const headChunks: Buffer[] = [];
  let headBytes = 0;
  let headerChecked = false;
  let totalBytes = 0;

  const cleanup = () => {
    try {
      ws.destroy();
    } catch {
      // ignore
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.length === 0) continue;

      totalBytes += value.length;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        cleanup();
        return {
          ok: false,
          error: `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
          status: 413,
        };
      }

      const chunkBuf = Buffer.from(value);
      if (!headerChecked) {
        headChunks.push(chunkBuf.subarray(0, Math.max(0, 64 - headBytes)));
        headBytes += chunkBuf.length;
        if (headBytes >= 16) {
          const headBuf = Buffer.concat(headChunks);
          const headerErr = verifyHeader(headBuf);
          if (headerErr) {
            await reader.cancel().catch(() => {});
            cleanup();
            return { ok: false, error: headerErr, status: 400 };
          }
          headerChecked = true;
          headChunks.length = 0;
        }
      }

      if (!ws.write(chunkBuf)) {
        await new Promise<void>((resolve, reject) => {
          ws.once("drain", resolve);
          ws.once("error", reject);
        });
      }
    }

    if (!headerChecked) {
      const headBuf = Buffer.concat(headChunks);
      const headerErr = verifyHeader(headBuf);
      if (headerErr) {
        cleanup();
        return { ok: false, error: headerErr, status: 400 };
      }
    }

    await new Promise<void>((resolve, reject) => {
      ws.on("finish", resolve);
      ws.on("error", reject);
      ws.end();
    });

    if (totalBytes <= 0) {
      cleanup();
      return { ok: false, error: "Uploaded file is empty.", status: 400 };
    }

    return { ok: true, tmpPath, totalBytes };
  } catch {
    await reader.cancel().catch(() => {});
    cleanup();
    return { ok: false, error: "Failed to stream uploaded file.", status: 400 };
  }
}

export async function streamAndValidateUploadedDocument(
  file: File,
  opts: { allowedKinds: Array<"PDF" | "DOCX">; maxBytes?: number }
): Promise<
  | { ok: true; tmpPath: string; totalBytes: number; kind: "PDF" | "DOCX"; safeFileName: string }
  | { ok: false; error: string; status: number }
> {
  const maxBytes = opts.maxBytes ?? MAX_UPLOAD_BYTES;
  const nameMeta = validateFilenameMeta(file?.name || "");
  if ("error" in nameMeta) {
    return { ok: false, error: nameMeta.error, status: 400 };
  }

  const mime = (file.type || "").toLowerCase();
  const isPdfExt = nameMeta.ext === ".pdf" && opts.allowedKinds.includes("PDF");
  const isDocxExt = nameMeta.ext === ".docx" && opts.allowedKinds.includes("DOCX");

  if (!isPdfExt && !isDocxExt) {
    return {
      ok: false,
      error: `Only ${opts.allowedKinds.join(" / ")} documents are accepted.`,
      status: 400,
    };
  }

  if (isPdfExt) {
    const allowedPdfMimes = new Set(["", "application/pdf", "application/x-pdf", "application/octet-stream"]);
    if (!allowedPdfMimes.has(mime)) {
      return { ok: false, error: "Invalid MIME type for PDF file.", status: 400 };
    }
  } else if (isDocxExt) {
    const allowedDocxMimes = new Set([
      "",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/zip",
      "application/octet-stream",
    ]);
    if (!allowedDocxMimes.has(mime)) {
      return { ok: false, error: "Invalid MIME type for DOCX file.", status: 400 };
    }
  }

  const streamed = await streamUploadedFileToTemp(file, maxBytes, (headBuf) => {
    if (hasActiveScriptHeader(headBuf)) {
      return "Executable or active script content rejected.";
    }
    if (isPdfExt && !isPdfMagicBytes(headBuf)) {
      return "File content does not match PDF magic bytes (%PDF-).";
    }
    if (isDocxExt && !isZipMagicBytes(headBuf)) {
      return "File content does not match DOCX/OOXML archive signature.";
    }
    return null;
  });

  if (!streamed.ok) return streamed;

  return {
    ok: true,
    tmpPath: streamed.tmpPath,
    totalBytes: streamed.totalBytes,
    kind: isPdfExt ? "PDF" : "DOCX",
    safeFileName: nameMeta.safeFileName,
  };
}

export async function streamAndValidateUploadedImage(
  file: File,
  opts?: { maxBytes?: number }
): Promise<
  | { ok: true; tmpPath: string; totalBytes: number; detectedExt: "jpg" | "png" | "webp" | "gif"; safeFileName: string }
  | { ok: false; error: string; status: number }
> {
  const maxBytes = opts?.maxBytes ?? MAX_UPLOAD_BYTES;
  const nameMeta = validateFilenameMeta(file?.name || "");
  if ("error" in nameMeta) {
    return { ok: false, error: nameMeta.error, status: 400 };
  }

  const allowedImgExts = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
  if (!allowedImgExts.has(nameMeta.ext)) {
    return { ok: false, error: "Only JPG, PNG, WebP, or GIF images are allowed.", status: 400 };
  }

  const mime = (file.type || "").toLowerCase();
  const allowedMimes = new Set(["", "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "application/octet-stream"]);
  if (!allowedMimes.has(mime)) {
    return { ok: false, error: "Invalid image MIME type.", status: 400 };
  }

  let detectedFormat: "jpg" | "png" | "webp" | "gif" | null = null;
  const streamed = await streamUploadedFileToTemp(file, maxBytes, (headBuf) => {
    if (hasActiveScriptHeader(headBuf)) {
      return "Executable or SVG/HTML active content rejected.";
    }
    const fmt = isImageMagicBytes(headBuf);
    if (!fmt) {
      return "File content does not match valid image magic bytes.";
    }
    detectedFormat = fmt;
    return null;
  });

  if (!streamed.ok) return streamed;
  return {
    ok: true,
    tmpPath: streamed.tmpPath,
    totalBytes: streamed.totalBytes,
    detectedExt: detectedFormat || "jpg",
    safeFileName: nameMeta.safeFileName,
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
