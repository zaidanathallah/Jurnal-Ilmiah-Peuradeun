import fs from "node:fs";
import path from "node:path";

export const STORAGE_ROOT = path.resolve(process.cwd(), "storage");
export const MANUSCRIPTS_DIR = path.join(STORAGE_ROOT, "manuscripts");
export const GALLEYS_DIR = path.join(STORAGE_ROOT, "galleys");
export const PDF_CACHE_DIR = path.join(STORAGE_ROOT, "pdf-cache");
export const SYNCED_COVERS_DIR = path.resolve(process.cwd(), "public", "uploads", "synced");

export function getPdfCacheMaxBytes(): number {
  const mb = Number(process.env.PDF_CACHE_MAX_MB || "500");
  const validMb = Number.isFinite(mb) && mb >= 10 ? mb : 500;
  return Math.floor(validMb * 1024 * 1024);
}

export function ensureStorageDirs() {
  fs.mkdirSync(MANUSCRIPTS_DIR, { recursive: true });
  fs.mkdirSync(GALLEYS_DIR, { recursive: true });
  fs.mkdirSync(PDF_CACHE_DIR, { recursive: true });
  fs.mkdirSync(SYNCED_COVERS_DIR, { recursive: true });
}

function assertInsideRoot(rootDir: string, targetAbsPath: string): string {
  const resolved = path.resolve(targetAbsPath);
  const rootWithSep = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) {
    throw new Error("Path traversal attempt outside storage directory blocked.");
  }
  return resolved;
}

export function resolveStoragePath(relPath: string): string | null {
  if (!relPath || relPath.includes("\0") || relPath.includes("..")) {
    return null;
  }
  try {
    const candidate = path.isAbsolute(relPath) ? relPath : path.resolve(process.cwd(), relPath);
    const safeAbs = assertInsideRoot(STORAGE_ROOT, candidate);
    if (!fs.existsSync(safeAbs)) return null;
    const stat = fs.statSync(safeAbs);
    if (!stat.isFile()) return null;
    return safeAbs;
  } catch {
    return null;
  }
}

export function getSafeCacheTargetPath(fileName: string): {
  absPath: string;
  relPath: string;
  safeName: string;
} {
  ensureStorageDirs();
  const baseName = path.basename(fileName.replace(/\0/g, ""));
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, "_") || `cached-${Date.now()}.pdf`;
  const absPath = assertInsideRoot(PDF_CACHE_DIR, path.join(PDF_CACHE_DIR, safeName));
  return {
    absPath,
    relPath: `storage/pdf-cache/${safeName}`,
    safeName,
  };
}

export function saveStorageFile(
  subdir: "manuscripts" | "galleys" | "pdf-cache",
  fileName: string,
  data: Buffer | Uint8Array
): string {
  ensureStorageDirs();
  const baseName = path.basename(fileName.replace(/\0/g, ""));
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, "_") || `upload-${Date.now()}.pdf`;
  const targetDir =
    subdir === "galleys"
      ? GALLEYS_DIR
      : subdir === "pdf-cache"
        ? PDF_CACHE_DIR
        : MANUSCRIPTS_DIR;
  const absPath = assertInsideRoot(targetDir, path.join(targetDir, safeName));
  fs.writeFileSync(absPath, data);
  return path.join("storage", subdir, safeName).replace(/\\/g, "/");
}

export function readStorageFile(relPath: string): Buffer | null {
  const safeAbs = resolveStoragePath(relPath);
  if (!safeAbs) return null;
  try {
    return fs.readFileSync(safeAbs);
  } catch {
    return null;
  }
}

export function touchStorageFile(absPath: string): void {
  try {
    const stat = fs.statSync(absPath);
    fs.utimesSync(absPath, new Date(), stat.mtime);
  } catch {
    // Non-fatal touch failure
  }
}

function measureDir(dir: string): { totalBytes: number; fileCount: number } {
  if (!fs.existsSync(dir)) return { totalBytes: 0, fileCount: 0 };
  let totalBytes = 0;
  let fileCount = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isFile() && !ent.name.startsWith(".tmp-")) {
      try {
        totalBytes += fs.statSync(p).size;
        fileCount++;
      } catch {
        // ignore race
      }
    } else if (ent.isDirectory()) {
      const sub = measureDir(p);
      totalBytes += sub.totalBytes;
      fileCount += sub.fileCount;
    }
  }
  return { totalBytes, fileCount };
}

export function getStorageUsageStats() {
  ensureStorageDirs();
  const pdfCache = measureDir(PDF_CACHE_DIR);
  const manuscripts = measureDir(MANUSCRIPTS_DIR);
  const galleys = measureDir(GALLEYS_DIR);
  const syncedCovers = measureDir(SYNCED_COVERS_DIR);
  const maxCacheBytes = getPdfCacheMaxBytes();

  return {
    pdfCacheBytes: pdfCache.totalBytes,
    pdfCacheFiles: pdfCache.fileCount,
    maxCacheBytes,
    maxCacheMb: Math.round(maxCacheBytes / (1024 * 1024)),
    localUploadsBytes: manuscripts.totalBytes + galleys.totalBytes,
    localUploadsFiles: manuscripts.fileCount + galleys.fileCount,
    syncedCoversBytes: syncedCovers.totalBytes,
    syncedCoversFiles: syncedCovers.fileCount,
  };
}

/** Evicts least-recently-used cached upstream PDFs whenever cache exceeds PDF_CACHE_MAX_MB (down below 80%). */
export function enforcePdfCacheLruBudget(): {
  evictedRelPaths: string[];
  freedBytes: number;
  remainingBytes: number;
} {
  ensureStorageDirs();
  const maxBytes = getPdfCacheMaxBytes();
  const targetBytes = Math.floor(maxBytes * 0.8);

  const entries: Array<{
    absPath: string;
    relPath: string;
    size: number;
    lastAccessMs: number;
  }> = [];
  let totalBytes = 0;

  for (const ent of fs.readdirSync(PDF_CACHE_DIR, { withFileTypes: true })) {
    if (!ent.isFile() || ent.name.startsWith(".tmp-")) continue;
    const absPath = path.join(PDF_CACHE_DIR, ent.name);
    try {
      const st = fs.statSync(absPath);
      totalBytes += st.size;
      entries.push({
        absPath,
        relPath: `storage/pdf-cache/${ent.name}`,
        size: st.size,
        lastAccessMs: Math.max(st.atimeMs, st.mtimeMs),
      });
    } catch {
      // ignore concurrent unlink
    }
  }

  if (totalBytes <= maxBytes) {
    return { evictedRelPaths: [], freedBytes: 0, remainingBytes: totalBytes };
  }

  // Sort oldest accessed FIRST
  entries.sort((a, b) => a.lastAccessMs - b.lastAccessMs);

  const evictedRelPaths: string[] = [];
  let freedBytes = 0;
  for (const item of entries) {
    if (totalBytes - freedBytes <= targetBytes) break;
    try {
      fs.unlinkSync(item.absPath);
      evictedRelPaths.push(item.relPath);
      freedBytes += item.size;
    } catch {
      // ignore if already removed
    }
  }

  return {
    evictedRelPaths,
    freedBytes,
    remainingBytes: Math.max(0, totalBytes - freedBytes),
  };
}

export function clearAllPdfCacheFiles(): { deletedFiles: number; freedBytes: number } {
  ensureStorageDirs();
  let deletedFiles = 0;
  let freedBytes = 0;
  for (const ent of fs.readdirSync(PDF_CACHE_DIR, { withFileTypes: true })) {
    if (!ent.isFile()) continue;
    const absPath = path.join(PDF_CACHE_DIR, ent.name);
    try {
      const st = fs.statSync(absPath);
      fs.unlinkSync(absPath);
      deletedFiles++;
      freedBytes += st.size;
    } catch {
      // ignore
    }
  }
  return { deletedFiles, freedBytes };
}

export function nodeStreamToWebReadable(nodeStream: fs.ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on("data", (chunk: Buffer | string) => {
        const bytes = typeof chunk === "string" ? Buffer.from(chunk) : new Uint8Array(chunk);
        controller.enqueue(bytes);
      });
      nodeStream.on("end", () => {
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
      nodeStream.on("error", (err) => {
        try {
          controller.error(err);
        } catch {
          // already errored
        }
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}
