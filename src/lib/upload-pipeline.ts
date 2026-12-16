import fs from "node:fs";
import path from "node:path";
import { inspectPdfBuffer } from "./pdf-engine";
import { compressPdfFile, type PdfCompressionResult } from "./pdf-compressor";
import { compressDocxMediaBuffer } from "./docx-compressor";
import { compressImageToWebp } from "./image-compressor";
import {
  assertInsideDir,
  COVER_UPLOADS_DIR,
  ensureStorageDirs,
  getSafeStorageTargetPath,
  MEDIA_UPLOADS_DIR,
} from "./storage";
import {
  streamAndValidateUploadedDocument,
  streamAndValidateUploadedImage,
} from "./security";

export interface ProcessedArticleDocument {
  relPath: string;
  absPath: string;
  fileName: string;
  kind: "PDF" | "DOCX";
  originalBytes: number;
  compressedBytes: number;
  savingsPct: number;
  pageCount: number;
  fullTextIndex: string | null;
  compressionSummary: string;
  pdfDetails?: PdfCompressionResult;
}

export async function processUploadedArticleDocument(
  file: File,
  opts: {
    allowedKinds: Array<"PDF" | "DOCX">;
    destSubdir: "manuscripts" | "galleys";
    fileNamePrefix: string;
  }
): Promise<
  | { ok: true; doc: ProcessedArticleDocument }
  | { ok: false; error: string; status: number }
> {
  const validated = await streamAndValidateUploadedDocument(file, {
    allowedKinds: opts.allowedKinds,
  });
  if (!validated.ok) return validated;

  ensureStorageDirs();
  const targetName = `${opts.fileNamePrefix}-${validated.safeFileName}`;
  const target = getSafeStorageTargetPath(opts.destSubdir, targetName);

  try {
    if (validated.kind === "PDF") {
      const pdfRes = await compressPdfFile(validated.tmpPath, target.absPath);
      let pageCount = 0;
      let fullTextIndex: string | null = null;
      try {
        const finalBytes = await fs.promises.readFile(target.absPath);
        const inspected = await inspectPdfBuffer(finalBytes);
        pageCount = inspected.pageCount;
        fullTextIndex = inspected.fullText ? inspected.fullText.slice(0, 120000) : null;
      } catch {
        // Non-fatal inspection fallback
      }

      const savingsPct =
        pdfRes.originalBytes > 0
          ? Math.max(
              0,
              Math.round(((pdfRes.originalBytes - pdfRes.compressedBytes) / pdfRes.originalBytes) * 100)
            )
          : 0;

      return {
        ok: true,
        doc: {
          relPath: target.relPath,
          absPath: target.absPath,
          fileName: validated.safeFileName,
          kind: "PDF",
          originalBytes: pdfRes.originalBytes,
          compressedBytes: pdfRes.compressedBytes,
          savingsPct,
          pageCount,
          fullTextIndex,
          compressionSummary: `${pdfRes.engine} (Stage ${pdfRes.stageUsed}, >=${pdfRes.dpiFloorApplied} DPI): ${(
            pdfRes.originalBytes / 1024
          ).toFixed(1)} KB -> ${(pdfRes.compressedBytes / 1024).toFixed(1)} KB (-${savingsPct}%)`,
          pdfDetails: pdfRes,
        },
      };
    }

    // DOCX media auto-compression
    const rawDocx = await fs.promises.readFile(validated.tmpPath);
    const docxRes = await compressDocxMediaBuffer(rawDocx);
    await fs.promises.writeFile(target.absPath, docxRes.buffer);
    const savingsPct =
      docxRes.originalBytes > 0
        ? Math.max(
            0,
            Math.round(((docxRes.originalBytes - docxRes.compressedBytes) / docxRes.originalBytes) * 100)
          )
        : 0;

    return {
      ok: true,
      doc: {
        relPath: target.relPath,
        absPath: target.absPath,
        fileName: validated.safeFileName,
        kind: "DOCX",
        originalBytes: docxRes.originalBytes,
        compressedBytes: docxRes.compressedBytes,
        savingsPct,
        pageCount: 0,
        fullTextIndex: null,
        compressionSummary: `DOCX Media Optimizer (${docxRes.imagesOptimized} images compressed): ${(
          docxRes.originalBytes / 1024
        ).toFixed(1)} KB -> ${(docxRes.compressedBytes / 1024).toFixed(1)} KB (-${savingsPct}%)`,
      },
    };
  } finally {
    try {
      if (fs.existsSync(validated.tmpPath)) fs.unlinkSync(validated.tmpPath);
    } catch {
      // ignore
    }
  }
}

export interface ProcessedUploadedImage {
  publicUrl: string;
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
  savingsPct: number;
  width: number;
  height: number;
  qualityUsed: number;
  format: "webp";
}

export async function processUploadedImageFile(
  file: File,
  opts: { kind: "cover" | "banner" | "logo"; fileNamePrefix?: string }
): Promise<
  | { ok: true; image: ProcessedUploadedImage }
  | { ok: false; error: string; status: number }
> {
  const validated = await streamAndValidateUploadedImage(file);
  if (!validated.ok) return validated;

  ensureStorageDirs();
  const maxWidth = opts.kind === "cover" ? 700 : 1000;
  const targetDir = opts.kind === "cover" ? COVER_UPLOADS_DIR : MEDIA_UPLOADS_DIR;
  const publicSub = opts.kind === "cover" ? "/uploads/covers" : "/uploads/media";

  try {
    const compressed = await compressImageToWebp(validated.tmpPath, {
      maxWidth,
      targetMaxBytes: 98 * 1024,
      initialBytes: validated.totalBytes,
    });

    const baseSafe = path
      .basename(validated.safeFileName, path.extname(validated.safeFileName))
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    const prefix = opts.fileNamePrefix || opts.kind;
    const finalName = `${prefix}-${Date.now()}-${baseSafe || "asset"}.webp`;
    const absDest = assertInsideDir(targetDir, path.join(targetDir, finalName));
    await fs.promises.writeFile(absDest, compressed.buffer);

    const savingsPct =
      compressed.originalBytes > 0
        ? Math.max(
            0,
            Math.round(
              ((compressed.originalBytes - compressed.compressedBytes) / compressed.originalBytes) * 100
            )
          )
        : 0;

    return {
      ok: true,
      image: {
        publicUrl: `${publicSub}/${finalName}`,
        fileName: finalName,
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        savingsPct,
        width: compressed.width,
        height: compressed.height,
        qualityUsed: compressed.qualityUsed,
        format: "webp",
      },
    };
  } finally {
    try {
      if (fs.existsSync(validated.tmpPath)) fs.unlinkSync(validated.tmpPath);
    } catch {
      // ignore
    }
  }
}
