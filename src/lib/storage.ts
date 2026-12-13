import fs from "node:fs";
import path from "node:path";

export const STORAGE_ROOT = path.resolve(process.cwd(), "storage");
export const MANUSCRIPTS_DIR = path.join(STORAGE_ROOT, "manuscripts");
export const GALLEYS_DIR = path.join(STORAGE_ROOT, "galleys");

export function ensureStorageDirs() {
  fs.mkdirSync(MANUSCRIPTS_DIR, { recursive: true });
  fs.mkdirSync(GALLEYS_DIR, { recursive: true });
}

function assertInsideStorage(targetAbsPath: string): string {
  const resolved = path.resolve(targetAbsPath);
  const rootWithSep = STORAGE_ROOT.endsWith(path.sep) ? STORAGE_ROOT : `${STORAGE_ROOT}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) {
    throw new Error("Path traversal attempt outside storage directory blocked.");
  }
  return resolved;
}

export function saveStorageFile(
  subdir: "manuscripts" | "galleys",
  fileName: string,
  data: Buffer | Uint8Array
): string {
  ensureStorageDirs();
  const baseName = path.basename(fileName.replace(/\0/g, ""));
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, "_") || `upload-${Date.now()}.pdf`;
  const targetDir = subdir === "galleys" ? GALLEYS_DIR : MANUSCRIPTS_DIR;
  const absPath = assertInsideStorage(path.join(targetDir, safeName));
  fs.writeFileSync(absPath, data);
  return path.join("storage", subdir, safeName).replace(/\\/g, "/");
}

export function readStorageFile(relPath: string): Buffer | null {
  if (!relPath || relPath.includes("\0") || relPath.includes("..")) {
    return null;
  }
  try {
    const candidate = path.isAbsolute(relPath) ? relPath : path.resolve(process.cwd(), relPath);
    const safeAbs = assertInsideStorage(candidate);
    if (!fs.existsSync(safeAbs)) return null;
    const stat = fs.statSync(safeAbs);
    if (!stat.isFile()) return null;
    return fs.readFileSync(safeAbs);
  } catch {
    return null;
  }
}
