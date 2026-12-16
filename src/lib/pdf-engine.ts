import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface PdfInspectionResult {
  pageCount: number;
  fullText: string;
  pagesText: string[];
  pdfTitle?: string;
}

export interface GalleyStampMetadata {
  articleId?: number;
  volume: number;
  number: number;
  year: number;
  monthLabel?: string;
  pages: string;
  doi: string;
  publishedDate: string;
  title: string;
  authors?: string;
  articleUrl?: string;
  addVisualStamp?: boolean;
}

async function getPdfJs() {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const workerPath = path.join(
    process.cwd(),
    "node_modules",
    "pdfjs-dist",
    "legacy",
    "build",
    "pdf.worker.mjs"
  );
  if (pdfjsLib.GlobalWorkerOptions && fs.existsSync(workerPath)) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
  }
  return pdfjsLib;
}

export async function inspectPdfBuffer(buffer: Buffer | Uint8Array): Promise<PdfInspectionResult> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pageCount = pdfDoc.getPageCount();
  const pdfTitle = pdfDoc.getTitle() || undefined;

  let fullText = "";
  const pagesText: string[] = [];

  try {
    const pdfjsLib = await getPdfJs();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(bytes),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    const doc = await loadingTask.promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let lastY: number | null = null;
      let currentLine = "";
      for (const item of textContent.items) {
        if ("str" in item) {
          const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = item.str;
          } else {
            currentLine +=
              (currentLine && item.str && !currentLine.endsWith(" ") && !item.str.startsWith(" ")
                ? " "
                : "") + item.str;
          }
          if (y !== null) lastY = y;
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pagesText.push(lines.join("\n"));
    }
    fullText = pagesText.join("\n\n--- PAGE BREAK ---\n\n");
    const maybeDoc = doc as unknown as { destroy?: () => Promise<void> };
    if (typeof maybeDoc.destroy === "function") {
      await maybeDoc.destroy();
    } else if (typeof loadingTask.destroy === "function") {
      await loadingTask.destroy();
    }
  } catch (err) {
    console.warn("[pdf-engine] pdfjs text extraction fallback:", err);
  }

  return {
    pageCount,
    fullText,
    pagesText,
    pdfTitle,
  };
}

function formatReadableDate(isoOrString: string): string {
  const dt = new Date(isoOrString);
  if (Number.isNaN(dt.getTime())) return isoOrString;
  return dt.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export async function stampGalleyMetadata(
  buffer: Buffer | Uint8Array,
  meta: GalleyStampMetadata
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pageCount = pdfDoc.getPageCount();

  pdfDoc.setTitle(meta.title);
  if (meta.authors) pdfDoc.setAuthor(meta.authors);
  pdfDoc.setSubject(
    `Jurnal Ilmiah Peuradeun | Vol. ${meta.volume}, No. ${meta.number} (${meta.year}) | Pages: ${meta.pages} | DOI: ${meta.doi}`
  );
  pdfDoc.setCreator("Jurnal Ilmiah Peuradeun - OJS 3 Galley Engine");
  pdfDoc.setProducer("SCAD Independent | Open Journal Systems Publishing Pipeline");
  pdfDoc.setKeywords([
    "Jurnal Ilmiah Peuradeun",
    `Vol. ${meta.volume} No. ${meta.number} (${meta.year})`,
    `DOI:${meta.doi}`,
    "CC-BY-SA 4.0",
  ]);

  if (meta.addVisualStamp !== false && pageCount > 0) {
    const timesRoman = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    const timesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const issueMonth =
      meta.monthLabel ||
      (meta.number === 1 ? "January" : meta.number === 2 ? "May" : "September");
    const volText = `Vol. ${meta.volume}, No. ${meta.number}, ${issueMonth} ${meta.year}`;
    const pagesText = `Pages: ${meta.pages}`;
    const doiText = meta.doi.startsWith("http") ? meta.doi : `https://doi.org/${meta.doi}`;
    const pubDateText = formatReadableDate(meta.publishedDate);
    const baseUrl = (
      process.env.APP_BASE_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "https://journal.scadindependent.com"
    ).replace(/\/+$/, "");
    const articleUrl =
      meta.articleUrl ||
      (meta.articleId
        ? `${baseUrl}/index.php/jipeuradeun/article/view/${meta.articleId}`
        : "");

    let replacedDraftPlaceholders = false;

    try {
      const pdfjsLib = await getPdfJs();
      const scanTask = pdfjsLib.getDocument({
        data: new Uint8Array(bytes),
        disableFontFace: true,
        verbosity: 0,
      });
      const doc = await scanTask.promise;

      type PdfTextItem = { str: string; transform: number[]; width: number; height: number };

      for (let pageIdx = 0; pageIdx < doc.numPages; pageIdx++) {
        const jsPage = await doc.getPage(pageIdx + 1);
        const tc = await jsPage.getTextContent();
        const libPage = pdfDoc.getPage(pageIdx);
        const items: PdfTextItem[] = [];
        for (const raw of tc.items) {
          if ("str" in raw && "transform" in raw && Array.isArray(raw.transform) && raw.str.trim().length > 0) {
            items.push({
              str: raw.str,
              transform: raw.transform,
              width: "width" in raw ? Number(raw.width) : 40,
              height: "height" in raw ? Number(raw.height) : 10,
            });
          }
        }

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const text = item.str.trim();
          const x = item.transform[4];
          const y = item.transform[5];
          const w = Math.max(item.width || 40, 20);

          if (/^Vol\.\s*X,\s*No\.\s*X/i.test(text)) {
            replacedDraftPlaceholders = true;
            libPage.drawRectangle({
              x: x - 2,
              y: y - 2,
              width: Math.max(w + 60, 150),
              height: 11,
              color: rgb(1, 1, 1),
            });
            libPage.drawText(volText, {
              x,
              y,
              size: 8.5,
              font: pageIdx === 0 ? timesBold : timesRoman,
              color: rgb(0.08, 0.08, 0.12),
            });
          } else if (pageIdx === 0 && /^Pages:\s*xxx$/i.test(text)) {
            replacedDraftPlaceholders = true;
            libPage.drawRectangle({
              x: x - 2,
              y: y - 2,
              width: 120,
              height: 11,
              color: rgb(1, 1, 1),
            });
            libPage.drawText(pagesText, {
              x,
              y,
              size: 8.5,
              font: timesBold,
              color: rgb(0.08, 0.08, 0.12),
            });
          } else if (
            pageIdx === 0 &&
            /^DOI:/i.test(text) &&
            items[i + 1] &&
            /^xxx$/i.test(items[i + 1].str.trim()) &&
            Math.abs(items[i + 1].transform[5] - y) <= 4
          ) {
            replacedDraftPlaceholders = true;
            const next = items[i + 1];
            libPage.drawRectangle({
              x: next.transform[4] - 2,
              y: next.transform[5] - 2,
              width: 210,
              height: 11,
              color: rgb(1, 1, 1),
            });
            libPage.drawText(doiText, {
              x: next.transform[4],
              y: next.transform[5],
              size: 8.5,
              font: timesRoman,
              color: rgb(0.059, 0.078, 0.714),
            });
          } else if (
            pageIdx === 0 &&
            /^Published:/i.test(text) &&
            items[i + 1] &&
            /^xxx$/i.test(items[i + 1].str.trim()) &&
            Math.abs(items[i + 1].transform[5] - y) <= 4
          ) {
            replacedDraftPlaceholders = true;
            const next = items[i + 1];
            libPage.drawRectangle({
              x: next.transform[4] - 2,
              y: next.transform[5] - 2,
              width: 95,
              height: 10,
              color: rgb(1, 1, 1),
            });
            libPage.drawText(pubDateText, {
              x: next.transform[4],
              y: next.transform[5],
              size: 7.5,
              font: timesRoman,
              color: rgb(0.08, 0.08, 0.12),
            });
          } else if (pageIdx === 0 && /^Article Url:$/i.test(text) && articleUrl) {
            replacedDraftPlaceholders = true;
            libPage.drawText(` ${articleUrl}`, {
              x: x + w + 2,
              y,
              size: 7.5,
              font: timesRoman,
              color: rgb(0.059, 0.078, 0.714),
            });
          }
        }
      }
      const maybeDoc = doc as unknown as { destroy?: () => Promise<void> };
      if (typeof maybeDoc.destroy === "function") {
        await maybeDoc.destroy();
      } else if (typeof scanTask.destroy === "function") {
        await scanTask.destroy();
      }
    } catch (err) {
      console.warn("[pdf-engine] template coordinate scan fallback:", err);
    }

    if (!replacedDraftPlaceholders) {
      const firstPage = pdfDoc.getPage(0);
      const { width } = firstPage.getSize();
      const stampLine = `${volText} | ${pagesText} | DOI: ${doiText} | Published: ${meta.publishedDate}`;
      firstPage.drawRectangle({
        x: 24,
        y: 12,
        width: Math.max(width - 48, 200),
        height: 16,
        color: rgb(0.925, 0.933, 0.988),
        borderColor: rgb(0.788, 0.635, 0.153),
        borderWidth: 0.6,
      });
      firstPage.drawText("JIP OJS RECORD:", {
        x: 30,
        y: 17,
        size: 6.5,
        font: helveticaBold,
        color: rgb(0.059, 0.078, 0.714),
      });
      firstPage.drawText(stampLine, {
        x: 94,
        y: 17,
        size: 6.5,
        font: helvetica,
        color: rgb(0.114, 0.114, 0.169),
      });
    }
  }

  const pdfBytes = await pdfDoc.save({
    useObjectStreams: true,
    objectsPerTick: 50,
  });
  return { pdfBytes, pageCount };
}
