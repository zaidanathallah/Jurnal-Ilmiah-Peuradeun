import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";

// Prioritize IPv4 ahead of IPv6 to prevent dual-stack connection timeouts on OJS hosts
dns.setDefaultResultOrder("ipv4first");

export const DEFAULT_UPSTREAM_TIMEOUT_MS = 25_000;
export const DEFAULT_RETRY_DELAYS_MS = [5000, 10000];

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Connection: "keep-alive",
  "Upgrade-Insecure-Requests": "1",
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildHostFallbackUrls(rawUrl: string): string[] {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (host === "www.journal.scadindependent.org" || host === "journal.scadindependent.org") {
      const canonical = new URL(u.toString());
      canonical.protocol = "https:";
      canonical.hostname = "journal.scadindependent.org";
      return [canonical.toString()];
    }
  } catch {
    // keep rawUrl fallback below
  }
  return [rawUrl];
}

export function formatDetailedNetworkError(
  err: unknown,
  url: string,
  status?: number
): string {
  if (typeof status === "number" && status > 0) {
    return `HTTP ${status} on ${url}`;
  }
  const e = err as {
    name?: string;
    message?: string;
    code?: string;
    cause?: { code?: string; message?: string; errno?: string | number; address?: string; port?: number };
  };
  if (e?.message && (/^\[[A-Z0-9_]+\]/.test(e.message) || /^HTTP \d{3}\b/.test(e.message))) {
    return e.message;
  }
  const code = e?.cause?.code || e?.code || e?.name || "NET_ERR";
  const causeMsg = e?.cause?.message || "";
  const topMsg = e?.message && e.message !== "fetch failed" ? e.message : "";
  const addrInfo =
    e?.cause?.address && e?.cause?.port ? ` (${e.cause.address}:${e.cause.port})` : "";
  const detail = [causeMsg, topMsg].filter(Boolean).join(" | ") || "Connection failed";
  return `[${code}]${addrInfo} ${url} -> ${detail}`;
}

async function nodeHttpsRequestRaw(
  targetUrl: string,
  headers: Record<string, string>,
  timeoutMs: number,
  maxRedirects = 5
): Promise<{
  status: number;
  headers: http.IncomingHttpHeaders;
  stream: Readable;
  finalUrl: string;
}> {
  let currentUrl = targetUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = new URL(currentUrl);
    const isHttps = parsed.protocol === "https:";
    const mod = isHttps ? https : http;

    const incoming = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const req = mod.request(
        parsed,
        {
          method: "GET",
          family: 4,
          timeout: timeoutMs,
          headers,
        },
        (res) => resolve(res)
      );
      req.on("timeout", () => {
        const timeoutErr = Object.assign(new Error(`Socket timeout after ${timeoutMs}ms`), {
          code: "ETIMEDOUT",
        });
        req.destroy(timeoutErr);
      });
      req.on("error", reject);
      req.end();
    });

    const st = incoming.statusCode || 0;
    const loc = incoming.headers.location;
    if ([301, 302, 303, 307, 308].includes(st) && loc) {
      incoming.resume();
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }

    return {
      status: st,
      headers: incoming.headers,
      stream: incoming,
      finalUrl: currentUrl,
    };
  }

  throw new Error(`Exceeded maximum redirects (${maxRedirects}) on ${targetUrl}`);
}

async function readStreamCapped(stream: Readable, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    stream.on("data", (chunk: Buffer | string) => {
      const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      total += buf.length;
      if (total > maxBytes) {
        stream.destroy();
        reject(new Error(`Response exceeded max limit (${maxBytes} bytes)`));
        return;
      }
      chunks.push(buf);
    });
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

async function readWebBodyCapped(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Buffer> {
  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value || value.length === 0) continue;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error(`Response exceeded max limit (${maxBytes} bytes)`);
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export interface ResilientFetchResult {
  status: number;
  url: string;
  body: Buffer;
  contentType: string;
  transport: "fetch" | "node-https";
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

/**
 * Fetches an external resource using browser-like headers, IPv4-first DNS,
 * configurable timeout (default 26s), 3 retries (1.5s / 3s / 6s), non-www <-> www fallback,
 * and native node:https (family: 4) socket fallback if undici fetch throws connection/SSL errors.
 */
export async function resilientFetch(
  url: string,
  opts?: {
    accept?: string;
    timeoutMs?: number;
    maxRetries?: number;
    maxBytes?: number;
    retryDelaysMs?: number[];
    maxWallMs?: number;
  }
): Promise<ResilientFetchResult> {
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_UPSTREAM_TIMEOUT_MS;
  const maxRetries = opts?.maxRetries ?? 3;
  const maxBytes = opts?.maxBytes ?? 8 * 1024 * 1024;
  const retryDelays = opts?.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const maxWallMs = opts?.maxWallMs ?? 90_000;
  const startedAtMs = Date.now();
  const headers: Record<string, string> = {
    ...BROWSER_HEADERS,
    ...(opts?.accept ? { Accept: opts.accept } : {}),
  };

  const candidates = buildHostFallbackUrls(url);
  const errors: string[] = [];

  for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
    const candidateUrl = candidates[cIdx];
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (attempt > 0 && Date.now() - startedAtMs >= maxWallMs) {
        break;
      }
      try {
        const res = await fetch(candidateUrl, {
          headers,
          redirect: "follow",
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (isRetryableStatus(res.status)) {
          const msg = formatDetailedNetworkError(null, candidateUrl, res.status);
          errors.push(msg);
          await res.body?.cancel().catch(() => {});
          // Polite backoff on 429/503 (5s-10s); stop after max 1 backoff retry to protect upstream
          const politeMax = res.status === 429 || res.status === 503 ? Math.min(maxRetries, 1) : maxRetries;
          if (attempt < politeMax) {
            await delay(retryDelays[attempt] ?? 8000);
            continue;
          }
          break;
        }

        if (!res.ok || !res.body) {
          await res.body?.cancel().catch(() => {});
          throw new Error(formatDetailedNetworkError(null, candidateUrl, res.status));
        }

        const cl = Number(res.headers.get("content-length") || "0");
        if (cl > maxBytes) {
          await res.body.cancel().catch(() => {});
          throw new Error(`Payload exceeds cap (${cl} > ${maxBytes}) on ${candidateUrl}`);
        }

        const body = await readWebBodyCapped(res.body, maxBytes);
        return {
          status: res.status,
          url: res.url || candidateUrl,
          body,
          contentType: res.headers.get("content-type") || "",
          transport: "fetch",
        };
      } catch (fetchErr) {
        const fetchDiag = formatDetailedNetworkError(fetchErr, candidateUrl);

        // Immediately try node:https (family: 4) fallback before retrying/switching host
        try {
          const nodeRes = await nodeHttpsRequestRaw(candidateUrl, headers, Math.min(timeoutMs, 8_000));
          if (isRetryableStatus(nodeRes.status)) {
            nodeRes.stream.resume();
            errors.push(formatDetailedNetworkError(null, nodeRes.finalUrl, nodeRes.status));
            if (attempt < maxRetries) {
              await delay(retryDelays[attempt] ?? 6000);
              continue;
            }
            break;
          }

          if (nodeRes.status < 200 || nodeRes.status >= 300) {
            nodeRes.stream.resume();
            throw new Error(formatDetailedNetworkError(null, nodeRes.finalUrl, nodeRes.status));
          }

          const body = await readStreamCapped(nodeRes.stream, maxBytes);
          return {
            status: nodeRes.status,
            url: nodeRes.finalUrl,
            body,
            contentType: String(nodeRes.headers["content-type"] || ""),
            transport: "node-https",
          };
        } catch (nodeErr) {
          const nodeDiag = formatDetailedNetworkError(nodeErr, candidateUrl);
          errors.push(`${fetchDiag} | node-https fallback: ${nodeDiag}`);

          // Hard 4xx client errors (except 429) shouldn't keep retrying this URL
          if (/HTTP 40\d|HTTP 41\d/.test(nodeDiag) && !/HTTP 429/.test(nodeDiag)) {
            break;
          }
          // If kernel TCP timeout already consumed >=25s and we still have alternate host to check, switch cleanly
          if (
            cIdx < candidates.length - 1 &&
            Date.now() - startedAtMs >= timeoutMs &&
            /ETIMEDOUT|Timeout|CONNECT_TIMEOUT/i.test(nodeDiag)
          ) {
            break;
          }
          if (attempt < maxRetries && Date.now() - startedAtMs < maxWallMs) {
            await delay(retryDelays[attempt] ?? 6000);
            continue;
          }
          break;
        }
      }
    }
  }

  const deduped = Array.from(new Set(errors));
  throw new Error(deduped.slice(-2).join(" || "));
}

/**
 * Opens an upstream readable stream for large PDFs using native fetch with automatic
 * non-www <-> www fallback, 3 retries, and node:https (family: 4) fallback — zero full-file RAM buffering.
 */
export async function resilientFetchStream(
  url: string,
  opts?: {
    accept?: string;
    timeoutMs?: number;
    maxRetries?: number;
  }
): Promise<{
  status: number;
  url: string;
  contentLength: number;
  webStream: ReadableStream<Uint8Array>;
}> {
  const timeoutMs = opts?.timeoutMs ?? 30_000;
  const maxRetries = opts?.maxRetries ?? 3;
  const retryDelays = DEFAULT_RETRY_DELAYS_MS;
  const headers: Record<string, string> = {
    ...BROWSER_HEADERS,
    Accept: opts?.accept || "application/pdf,*/*;q=0.8",
  };
  const candidates = buildHostFallbackUrls(url);
  const errors: string[] = [];

  for (const candidateUrl of candidates) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(candidateUrl, {
          headers,
          redirect: "follow",
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (isRetryableStatus(res.status)) {
          errors.push(formatDetailedNetworkError(null, candidateUrl, res.status));
          await res.body?.cancel().catch(() => {});
          if (attempt < maxRetries) {
            await delay(retryDelays[attempt] ?? 6000);
            continue;
          }
          break;
        }

        if (!res.ok || !res.body) {
          await res.body?.cancel().catch(() => {});
          throw new Error(formatDetailedNetworkError(null, candidateUrl, res.status));
        }

        return {
          status: res.status,
          url: res.url || candidateUrl,
          contentLength: Number(res.headers.get("content-length") || "0"),
          webStream: res.body,
        };
      } catch (fetchErr) {
        try {
          const nodeRes = await nodeHttpsRequestRaw(candidateUrl, headers, Math.min(timeoutMs, 15_000));
          if (isRetryableStatus(nodeRes.status)) {
            nodeRes.stream.resume();
            errors.push(formatDetailedNetworkError(null, nodeRes.finalUrl, nodeRes.status));
            if (attempt < maxRetries) {
              await delay(retryDelays[attempt] ?? 6000);
              continue;
            }
            break;
          }
          if (nodeRes.status < 200 || nodeRes.status >= 300) {
            nodeRes.stream.resume();
            throw new Error(formatDetailedNetworkError(null, nodeRes.finalUrl, nodeRes.status));
          }
          const webStream = Readable.toWeb(nodeRes.stream) as ReadableStream<Uint8Array>;
          return {
            status: nodeRes.status,
            url: nodeRes.finalUrl,
            contentLength: Number(nodeRes.headers["content-length"] || "0"),
            webStream,
          };
        } catch (nodeErr) {
          errors.push(
            `${formatDetailedNetworkError(fetchErr, candidateUrl)} | node-https: ${formatDetailedNetworkError(
              nodeErr,
              candidateUrl
            )}`
          );
          if (attempt < maxRetries) {
            await delay(retryDelays[attempt] ?? 6000);
            continue;
          }
        }
      }
    }
  }

  throw new Error(Array.from(new Set(errors)).slice(-2).join(" || "));
}
