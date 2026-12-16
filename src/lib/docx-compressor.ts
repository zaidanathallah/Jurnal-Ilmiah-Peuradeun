import AdmZip from "adm-zip";
import sharp from "sharp";

sharp.cache(false);
sharp.concurrency(1);

export interface DocxCompressionResult {
  buffer: Buffer;
  originalBytes: number;
  compressedBytes: number;
  imagesOptimized: number;
  keptOriginal: boolean;
}

/**
 * Lightly compresses large raster images inside OOXML `word/media/` without altering
 * filename extensions, XML relationships, vector shapes, or Word table/text formatting.
 */
export async function compressDocxMediaBuffer(inputBuffer: Buffer): Promise<DocxCompressionResult> {
  const originalBytes = inputBuffer.length;
  try {
    const zip = new AdmZip(inputBuffer);
    const entries = zip.getEntries();
    let imagesOptimized = 0;

    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const entryName = entry.entryName.toLowerCase();
      if (!entryName.startsWith("word/media/")) continue;

      const isJpg = entryName.endsWith(".jpg") || entryName.endsWith(".jpeg");
      const isPng = entryName.endsWith(".png");
      const isWebp = entryName.endsWith(".webp");
      if (!isJpg && !isPng && !isWebp) continue;

      const imgBuf = entry.getData();
      if (imgBuf.length < 36 * 1024) continue; // Keep small icons untouched

      try {
        const pipe = sharp(imgBuf, { failOn: "none", limitInputPixels: 25_000_000 })
          .rotate()
          .resize({
            width: 1200,
            withoutEnlargement: true,
            fit: "inside",
          });

        let nextBuf: Buffer;
        if (isJpg) {
          nextBuf = await pipe.jpeg({ quality: 78, mozjpeg: true }).toBuffer();
        } else if (isPng) {
          nextBuf = await pipe.png({ compressionLevel: 9, palette: true, quality: 82 }).toBuffer();
        } else {
          nextBuf = await pipe.webp({ quality: 78, effort: 4 }).toBuffer();
        }

        if (nextBuf.length < imgBuf.length * 0.94) {
          zip.updateFile(entry.entryName, nextBuf);
          imagesOptimized++;
        }
      } catch {
        // Keep original image entry untouched if unusual encoding
      }
    }

    if (imagesOptimized === 0) {
      return {
        buffer: inputBuffer,
        originalBytes,
        compressedBytes: originalBytes,
        imagesOptimized: 0,
        keptOriginal: true,
      };
    }

    const outBuf = zip.toBuffer();
    if (outBuf.length < originalBytes) {
      return {
        buffer: outBuf,
        originalBytes,
        compressedBytes: outBuf.length,
        imagesOptimized,
        keptOriginal: false,
      };
    }

    return {
      buffer: inputBuffer,
      originalBytes,
      compressedBytes: originalBytes,
      imagesOptimized: 0,
      keptOriginal: true,
    };
  } catch {
    return {
      buffer: inputBuffer,
      originalBytes,
      compressedBytes: originalBytes,
      imagesOptimized: 0,
      keptOriginal: true,
    };
  }
}
