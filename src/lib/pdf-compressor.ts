import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";
import { PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef } from "pdf-lib";
import sharp from "sharp";

const execFileAsync = promisify(execFile);

sharp.cache(false);
sharp.concurrency(1);

export type PdfCompressorEngineKind = "Ghostscript" | "QPDF" | "Fallback";

export interface PdfCompressionResult {
  engine: PdfCompressorEngineKind;
  engineDetail: string;
  stageUsed: 1 | 2;
  dpiFloorApplied: number;
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  keptOriginal: boolean;
}

const CLI_TIMEOUT_MS = 30_000;
const STAGE_2_THRESHOLD_BYTES = 950 * 1024; // Only escalate to 120 DPI if > 950 KB

// Strict Single-Worker Queue (max 1 concurrent PDF compression across whole Node process)
let queueTail: Promise<unknown> = Promise.resolve();
function enqueueSingleWorker<T>(fn: () => Promise<T>): Promise<T> {
  const next = queueTail.then(fn, fn);
  queueTail = next.catch(() => {});
  return next;
}

let cachedEngine: {
  kind: PdfCompressorEngineKind;
  binaryPath: string | null;
  detail: string;
} | null = null;

async function canRunBinary(bin: string, args: string[]): Promise<boolean> {
  try {
    await execFileAsync(bin, args, { timeout: 4000, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

function findWindowsGhostscriptExe(): string | null {
  if (process.platform !== "win32") return null;
  const roots = ["C:\\Program Files\\gs", "C:\\Program Files (x86)\\gs"];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    try {
      const dirs = fs.readdirSync(root).sort().reverse();
      for (const d of dirs) {
        const candidate64 = path.join(root, d, "bin", "gswin64c.exe");
        if (fs.existsSync(candidate64)) return candidate64;
        const candidate32 = path.join(root, d, "bin", "gswin32c.exe");
        if (fs.existsSync(candidate32)) return candidate32;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function detectPdfCompressorEngine(): Promise<{
  kind: PdfCompressorEngineKind;
  binaryPath: string | null;
  detail: string;
}> {
  if (cachedEngine) return cachedEngine;

  const gsCandidates = process.platform === "win32" ? ["gswin64c", "gswin32c", "gs"] : ["gs"];
  for (const bin of gsCandidates) {
    if (await canRunBinary(bin, ["--version"])) {
      cachedEngine = { kind: "Ghostscript", binaryPath: bin, detail: `Ghostscript (${bin})` };
      return cachedEngine;
    }
  }
  const winGs = findWindowsGhostscriptExe();
  if (winGs && (await canRunBinary(winGs, ["--version"]))) {
    cachedEngine = { kind: "Ghostscript", binaryPath: winGs, detail: `Ghostscript (${path.basename(winGs)})` };
    return cachedEngine;
  }

  if (await canRunBinary("qpdf", ["--version"])) {
    cachedEngine = { kind: "QPDF", binaryPath: "qpdf", detail: "QPDF (--recompress-flate)" };
    return cachedEngine;
  }

  cachedEngine = {
    kind: "Fallback",
    binaryPath: null,
    detail: "Fallback (pdf-lib object-streams + sharp XObject optimizer)",
  };
  return cachedEngine;
}

async function runGhostscriptPass(
  binPath: string,
  inPath: string,
  outPath: string,
  dpi: 150 | 120
): Promise<void> {
  // Never downsample below 120 DPI (safe anti-blur floor > 110 DPI); mono stays crisp 300 DPI.
  const args = [
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.4",
    "-dBufferSpace=32000000",
    "-dMaxBitmap=32000000",
    "-dNOPAUSE",
    "-dBATCH",
    "-dQUIET",
    "-dDetectDuplicateImages=true",
    "-dCompressFonts=true",
    "-dEmbedAllFonts=true",
    "-dSubsetFonts=true",
    "-dDownsampleColorImages=true",
    "-dColorImageDownsampleType=/Bicubic",
    `-dColorImageResolution=${dpi}`,
    "-dDownsampleGrayImages=true",
    "-dGrayImageDownsampleType=/Bicubic",
    `-dGrayImageResolution=${dpi}`,
    "-dDownsampleMonoImages=true",
    "-dMonoImageResolution=300",
    "-dAutoFilterColorImages=false",
    "-dAutoFilterGrayImages=false",
    "-dColorImageFilter=/DCTDecode",
    "-dGrayImageFilter=/DCTDecode",
    `-dJPEGQ=${dpi >= 150 ? 78 : 68}`,
    `-sOutputFile=${outPath}`,
    inPath,
  ];

  await execFileAsync(binPath, args, {
    timeout: CLI_TIMEOUT_MS,
    killSignal: "SIGKILL",
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
  });
}

async function runQpdfPass(inPath: string, outPath: string): Promise<void> {
  await execFileAsync(
    "qpdf",
    ["--object-streams=generate", "--recompress-flate", "--compression-level=9", inPath, outPath],
    {
      timeout: CLI_TIMEOUT_MS,
      killSignal: "SIGKILL",
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    }
  );
}

function resolveColorChannels(doc: PDFDocument, csVal: unknown): { channels: 1 | 3; isGray: boolean } | null {
  if (csVal === PDFName.of("DeviceRGB")) return { channels: 3, isGray: false };
  if (csVal === PDFName.of("DeviceGray")) return { channels: 1, isGray: true };
  if (csVal instanceof PDFRef) {
    const resolved = doc.context.lookup(csVal);
    if (resolved instanceof PDFArray && resolved.size() >= 2 && resolved.get(0) === PDFName.of("ICCBased")) {
      const profile = doc.context.lookup(resolved.get(1));
      if (profile instanceof PDFRawStream) {
        const nVal = profile.dict.get(PDFName.of("N"));
        if (nVal instanceof PDFNumber) {
          if (nVal.asNumber() === 3) return { channels: 3, isGray: false };
          if (nVal.asNumber() === 1) return { channels: 1, isGray: true };
        }
      }
    }
  }
  return null;
}

/**
 * Vector-preserving Node fallback: keeps 100% of vector text, fonts, and vector graphics intact
 * while downsampling & recompressing oversized embedded raster Image XObjects in-place + enabling object streams.
 */
async function runFallbackPdfOptimizePass(
  inPath: string,
  outPath: string,
  stage: 1 | 2
): Promise<void> {
  const rawInput = await fs.promises.readFile(inPath);
  const doc = await PDFDocument.load(rawInput, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  // 150 DPI on ~8.27" A4 width = ~1240 px; 120 DPI = ~990 px (floor strictly > 110 DPI)
  const maxImageDim = stage === 1 ? 1240 : 990;
  const jpegQuality = stage === 1 ? 78 : 68;

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const subtype = dict.get(PDFName.of("Subtype"));

    // Only touch raster Image XObjects when safe, OR tighten uncompressed streams
    if (subtype !== PDFName.of("Image")) {
      const filter = dict.get(PDFName.of("Filter"));
      if (!filter && obj.contents.length > 2048) {
        try {
          const deflated = zlib.deflateSync(obj.contents, { level: 9 });
          if (deflated.length < obj.contents.length) {
            dict.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
            dict.set(PDFName.of("Length"), PDFNumber.of(deflated.length));
            doc.context.assign(ref, PDFRawStream.of(dict, new Uint8Array(deflated)));
          }
        } catch {
          // Skip stream if non-deflatable
        }
      }
      continue;
    }

    // Never corrupt transparent alpha masks or indexed palette images
    if (dict.get(PDFName.of("SMask")) || dict.get(PDFName.of("Mask"))) continue;
    const bpcNode = dict.get(PDFName.of("BitsPerComponent"));
    const bpc = bpcNode instanceof PDFNumber ? bpcNode.asNumber() : 8;
    if (bpc !== 8) continue;

    const wNode = dict.get(PDFName.of("Width"));
    const hNode = dict.get(PDFName.of("Height"));
    if (!(wNode instanceof PDFNumber) || !(hNode instanceof PDFNumber)) continue;
    const width = wNode.asNumber();
    const height = hNode.asNumber();
    if (width <= 0 || height <= 0) continue;

    const csInfo = resolveColorChannels(doc, dict.get(PDFName.of("ColorSpace")));
    if (!csInfo) continue;

    const filter = dict.get(PDFName.of("Filter"));
    const currentLen = obj.contents.length;

    try {
      if (filter === PDFName.of("DCTDecode")) {
        if (width <= maxImageDim && height <= maxImageDim && currentLen < 35 * 1024) {
          continue;
        }
        const sharpRes = await sharp(Buffer.from(obj.contents), {
          failOn: "none",
          limitInputPixels: 25_000_000,
        })
          .resize({
            width: maxImageDim,
            height: maxImageDim,
            fit: "inside",
            withoutEnlargement: true,
          })
          .toColorspace(csInfo.isGray ? "b-w" : "srgb")
          .jpeg({ quality: jpegQuality, mozjpeg: true })
          .toBuffer({ resolveWithObject: true });

        if (sharpRes.data.length < currentLen * 0.94) {
          dict.set(PDFName.of("Width"), PDFNumber.of(sharpRes.info.width));
          dict.set(PDFName.of("Height"), PDFNumber.of(sharpRes.info.height));
          dict.set(
            PDFName.of("ColorSpace"),
            PDFName.of(csInfo.isGray ? "DeviceGray" : "DeviceRGB")
          );
          dict.set(PDFName.of("Length"), PDFNumber.of(sharpRes.data.length));
          doc.context.assign(ref, PDFRawStream.of(dict, new Uint8Array(sharpRes.data)));
        }
      } else if (
        filter === PDFName.of("FlateDecode") &&
        !dict.get(PDFName.of("DecodeParms")) &&
        (width > maxImageDim || height > maxImageDim || currentLen > 45 * 1024)
      ) {
        const expectedRawLen = width * height * csInfo.channels;
        if (expectedRawLen > 32 * 1024 * 1024) continue; // RAM guard
        const rawPixels = zlib.inflateSync(obj.contents);
        if (rawPixels.length !== expectedRawLen) continue;

        const sharpRes = await sharp(rawPixels, {
          raw: {
            width,
            height,
            channels: csInfo.channels,
          },
          limitInputPixels: 25_000_000,
        })
          .resize({
            width: maxImageDim,
            height: maxImageDim,
            fit: "inside",
            withoutEnlargement: true,
          })
          .toColorspace(csInfo.isGray ? "b-w" : "srgb")
          .jpeg({ quality: jpegQuality, mozjpeg: true })
          .toBuffer({ resolveWithObject: true });

        if (sharpRes.data.length < currentLen * 0.92) {
          dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
          dict.set(PDFName.of("Width"), PDFNumber.of(sharpRes.info.width));
          dict.set(PDFName.of("Height"), PDFNumber.of(sharpRes.info.height));
          dict.set(
            PDFName.of("ColorSpace"),
            PDFName.of(csInfo.isGray ? "DeviceGray" : "DeviceRGB")
          );
          dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
          dict.set(PDFName.of("Length"), PDFNumber.of(sharpRes.data.length));
          doc.context.assign(ref, PDFRawStream.of(dict, new Uint8Array(sharpRes.data)));
        }
      }
    } catch {
      // Preserve individual XObject unchanged if unusual PDF encoding
    }
  }

  const outBytes = await doc.save({
    useObjectStreams: true,
    objectsPerTick: 50,
  });
  await fs.promises.writeFile(outPath, outBytes);
}

/**
 * Compresses a PDF file on disk via strict Single-Worker Queue without ever loading
 * concurrent multi-PDF buffers or rasterizing vector text. Cleanly unlinks all tmp files.
 */
export async function compressPdfFile(
  inputAbsPath: string,
  outputAbsPath: string
): Promise<PdfCompressionResult> {
  return enqueueSingleWorker(async () => {
    const origStat = await fs.promises.stat(inputAbsPath);
    const originalBytes = origStat.size;
    const engine = await detectPdfCompressorEngine();

    const tmpDir = os.tmpdir();
    const uid = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const tmpStage1 = path.join(tmpDir, `jip-pdf-s1-${uid}.pdf`);
    const tmpStage2 = path.join(tmpDir, `jip-pdf-s2-${uid}.pdf`);

    let stageUsed: 1 | 2 = 1;
    let dpiFloorApplied = 150;
    let bestPath: string | null = null;
    let bestSize = originalBytes;

    try {
      if (engine.kind === "Ghostscript" && engine.binaryPath) {
        await runGhostscriptPass(engine.binaryPath, inputAbsPath, tmpStage1, 150);
        const s1 = fs.existsSync(tmpStage1) ? fs.statSync(tmpStage1).size : originalBytes;
        if (s1 > 0 && s1 < bestSize) {
          bestPath = tmpStage1;
          bestSize = s1;
        }
        if (s1 > STAGE_2_THRESHOLD_BYTES) {
          await runGhostscriptPass(engine.binaryPath, inputAbsPath, tmpStage2, 120);
          const s2 = fs.existsSync(tmpStage2) ? fs.statSync(tmpStage2).size : originalBytes;
          if (s2 > 0 && s2 < bestSize) {
            bestPath = tmpStage2;
            bestSize = s2;
            stageUsed = 2;
            dpiFloorApplied = 120;
          }
        }
      } else if (engine.kind === "QPDF") {
        await runQpdfPass(inputAbsPath, tmpStage1);
        const s1 = fs.existsSync(tmpStage1) ? fs.statSync(tmpStage1).size : originalBytes;
        if (s1 > 0 && s1 < bestSize) {
          bestPath = tmpStage1;
          bestSize = s1;
        }
      } else {
        await runFallbackPdfOptimizePass(inputAbsPath, tmpStage1, 1);
        const s1 = fs.existsSync(tmpStage1) ? fs.statSync(tmpStage1).size : originalBytes;
        if (s1 > 0 && s1 < bestSize) {
          bestPath = tmpStage1;
          bestSize = s1;
        }
        if (s1 > STAGE_2_THRESHOLD_BYTES) {
          await runFallbackPdfOptimizePass(inputAbsPath, tmpStage2, 2);
          const s2 = fs.existsSync(tmpStage2) ? fs.statSync(tmpStage2).size : originalBytes;
          if (s2 > 0 && s2 < bestSize) {
            bestPath = tmpStage2;
            bestSize = s2;
            stageUsed = 2;
            dpiFloorApplied = 120;
          }
        }
      }

      if (bestPath && fs.existsSync(bestPath) && bestSize < originalBytes) {
        await fs.promises.copyFile(bestPath, outputAbsPath);
        return {
          engine: engine.kind,
          engineDetail: engine.detail,
          stageUsed,
          dpiFloorApplied,
          originalBytes,
          compressedBytes: bestSize,
          savedBytes: originalBytes - bestSize,
          keptOriginal: false,
        };
      }

      if (path.resolve(inputAbsPath) !== path.resolve(outputAbsPath)) {
        await fs.promises.copyFile(inputAbsPath, outputAbsPath);
      }
      return {
        engine: engine.kind,
        engineDetail: engine.detail,
        stageUsed,
        dpiFloorApplied,
        originalBytes,
        compressedBytes: originalBytes,
        savedBytes: 0,
        keptOriginal: true,
      };
    } catch {
      if (path.resolve(inputAbsPath) !== path.resolve(outputAbsPath)) {
        await fs.promises.copyFile(inputAbsPath, outputAbsPath);
      }
      return {
        engine: engine.kind,
        engineDetail: engine.detail,
        stageUsed: 1,
        dpiFloorApplied: 150,
        originalBytes,
        compressedBytes: originalBytes,
        savedBytes: 0,
        keptOriginal: true,
      };
    } finally {
      for (const tmp of [tmpStage1, tmpStage2]) {
        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch {
          // ignore
        }
      }
    }
  });
}

export function clearCachedPdfEngineForTests() {
  cachedEngine = null;
}
