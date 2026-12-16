"use client";

export interface BrowserCompressedImage {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  wasCompressed: boolean;
}

/**
 * Compresses JPG/PNG/WebP images cleanly on an HTML5 Canvas prior to multipart upload,
 * preserving aspect ratio with adaptive WebP quality (0.82 -> 0.68) targeting < 100 KB.
 */
export async function compressImageFileInBrowser(
  file: File,
  opts?: { maxWidth?: number; targetBytes?: number }
): Promise<BrowserCompressedImage> {
  const originalBytes = file.size;
  const maxWidth = opts?.maxWidth ?? 1000;
  const targetBytes = opts?.targetBytes ?? 98 * 1024;

  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return {
      file,
      originalBytes,
      compressedBytes: originalBytes,
      width: 0,
      height: 0,
      wasCompressed: false,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Invalid image file"));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        file,
        originalBytes,
        compressedBytes: originalBytes,
        width: img.naturalWidth,
        height: img.naturalHeight,
        wasCompressed: false,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.82, 0.78, 0.74, 0.7, 0.68];
    let bestBlob: Blob | null = null;
    for (const q of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/webp", q)
      );
      if (!blob) break;
      bestBlob = blob;
      if (blob.size <= targetBytes) break;
    }

    if (!bestBlob) {
      return {
        file,
        originalBytes,
        compressedBytes: originalBytes,
        width: img.naturalWidth,
        height: img.naturalHeight,
        wasCompressed: false,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    const compressedFile = new File([bestBlob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalBytes,
      compressedBytes: compressedFile.size,
      width,
      height,
      wasCompressed: true,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
