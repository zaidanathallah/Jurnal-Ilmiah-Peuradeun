import fs from "node:fs";
import path from "node:path";

export const STORAGE_ROOT = path.join(process.cwd(), "storage");
export const MANUSCRIPTS_DIR = path.join(STORAGE_ROOT, "manuscripts");
export const GALLEYS_DIR = path.join(STORAGE_ROOT, "galleys");

export function ensureStorageDirs() {
  fs.mkdirSync(MANUSCRIPTS_DIR, { recursive: true });
  fs.mkdirSync(GALLEYS_DIR, { recursive: true });
}

export function saveStorageFile(subdir: "manuscripts" | "galleys", fileName: string, data: Buffer | Uint8Array): string {
  ensureStorageDirs();
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const relPath = path.join("storage", subdir, safeName).replace(/\\/g, "/");
  const absPath = path.join(process.cwd(), relPath);
  fs.writeFileSync(absPath, data);
  return relPath;
}

export function readStorageFile(relPath: string): Buffer | null {
  const absPath = path.isAbsolute(relPath) ? relPath : path.join(process.cwd(), relPath);
  if (!fs.existsSync(absPath)) return null;
  return fs.readFileSync(absPath);
}
