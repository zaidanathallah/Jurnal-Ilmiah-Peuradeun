import sharp from "sharp";

// Keep libvips memory strictly bounded for <= 1 GB RAM hosting
sharp.cache(false);
sharp.concurrency(1);

export interface CompressedImageResult {
  buffer: Buffer;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  qualityUsed: number;
  format: "webp";
}

export async function compressImageToWebp(
  input: Buffer | string,
  opts?: {
    maxWidth?: number;
    targetMaxBytes?: number;
    initialBytes?: number;
  }
): Promise<CompressedImageResult> {
  const maxWidth = opts?.maxWidth ?? 1000;
  const targetMaxBytes = opts?.targetMaxBytes ?? 98 * 1024; // < 100 KB target

  const probe = sharp(input, { failOn: "none", limitInputPixels: 25_000_000 });
  const meta = await probe.metadata();
  const originalBytes =
    opts?.initialBytes ??
    (Buffer.isBuffer(input) ? input.length : meta.size || 0);

  const qualities = [82, 78, 74, 70, 68];
  let bestBuf: Buffer | null = null;
  let bestInfo: { width: number; height: number } = {
    width: meta.width || maxWidth,
    height: meta.height || maxWidth,
  };
  let qualityUsed = 82;

  for (const q of qualities) {
    const pipeline = sharp(input, { failOn: "none", limitInputPixels: 25_000_000 })
      .rotate()
      .resize({
        width: maxWidth,
        withoutEnlargement: true,
        fit: "inside",
      })
      .webp({ quality: q, effort: 4, smartSubsample: true });

    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    bestBuf = data;
    bestInfo = { width: info.width, height: info.height };
    qualityUsed = q;
    if (data.length <= targetMaxBytes) {
      break;
    }
  }

  // If image is still > targetMaxBytes even at quality 68 (e.g., dense scan), gently scale width once
  if (bestBuf && bestBuf.length > targetMaxBytes && maxWidth > 600) {
    const fallbackWidth = Math.max(540, Math.round(maxWidth * 0.78));
    const { data, info } = await sharp(input, { failOn: "none", limitInputPixels: 25_000_000 })
      .rotate()
      .resize({
        width: fallbackWidth,
        withoutEnlargement: true,
        fit: "inside",
      })
      .webp({ quality: 68, effort: 4, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });

    if (data.length < bestBuf.length) {
      bestBuf = data;
      bestInfo = { width: info.width, height: info.height };
      qualityUsed = 68;
    }
  }

  const finalBuf = bestBuf || Buffer.alloc(0);
  return {
    buffer: finalBuf,
    originalBytes: originalBytes || finalBuf.length,
    compressedBytes: finalBuf.length,
    width: bestInfo.width,
    height: bestInfo.height,
    qualityUsed,
    format: "webp",
  };
}
