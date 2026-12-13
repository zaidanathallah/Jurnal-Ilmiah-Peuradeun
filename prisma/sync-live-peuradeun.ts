import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { PDFDocument } from "pdf-lib";
import { saveStorageFile } from "../src/lib/storage";
import { inspectPdfBuffer } from "../src/lib/pdf-engine";
import { isPdfMagicBytes } from "../src/lib/security";

const prisma = new PrismaClient();
const BASE_LIVE = "https://www.journal.scadindependent.org/index.php/jipeuradeun";

const SYNTHETIC_PLACEHOLDER_DOIS = [
  "10.26811/jip.v14i3.2443",
  "10.26811/jip.v14i3.2805",
  "10.26811/jip.v14i3.1632",
  "10.26811/jip.v14i3.2806",
  "10.26811/jip.v14i2.1984",
  "10.26811/jip.v14i1.1812",
];

function decodeHtml(str: string): string {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function stripTags(html: string): string {
  return decodeHtml(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function parseIssueSeries(series: string): { volume: number; number: number; year: number } | null {
  const m = series.match(/Vol\.?\s*(\d+)\s*No\.?\s*(\d+)\s*\((\d{4})\)/i);
  if (!m) return null;
  return {
    volume: Number(m[1]),
    number: Number(m[2]),
    year: Number(m[3]),
  };
}

async function fetchText(url: string, retries = 2): Promise<string> {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
      return await res.text();
    } catch (err) {
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  return "";
}

async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, idx: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return results;
}

interface ScrapedIssueStub {
  sourceIssueId: number;
  url: string;
  volume: number;
  number: number;
  year: number;
  title: string;
  publishedAt: Date | null;
  articles: Array<{
    sourceArticleId: number;
    url: string;
    pdfGalleyViewUrl: string | null;
    pages: string | null;
  }>;
}

function parseArticleDetailsHtml(html: string, sourceArticleId: number, fallbackPages: string | null) {
  const getMeta = (name: string): string => {
    const re = new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`, "i");
    return decodeHtml(html.match(re)?.[1] || "").trim();
  };

  const title =
    stripTags(html.match(/<h1 class="page_title">([\s\S]*?)<\/h1>/i)?.[1] || "") ||
    getMeta("citation_title");

  // Authors from <ul class="authors">
  const authors: Array<{
    fullName: string;
    affiliation: string | null;
    orcid: string | null;
  }> = [];
  const authorsBlock = html.match(/<ul class="authors">([\s\S]*?)<\/ul>/i)?.[1] || "";
  for (const liMatch of authorsBlock.matchAll(/<li>([\s\S]*?)<\/li>/gi)) {
    const li = liMatch[1];
    const name = stripTags(li.match(/<span class="name">([\s\S]*?)<\/span>/i)?.[1] || "");
    if (!name) continue;
    const affiliation = stripTags(
      li.match(/<span class="affiliation">([\s\S]*?)<\/span>/i)?.[1] || ""
    );
    const orcidHref = li.match(/<span class="orcid"[\s\S]*?href="([^"]+)"/i)?.[1] || null;
    authors.push({
      fullName: name.slice(0, 240),
      affiliation: affiliation ? affiliation.slice(0, 1000) : null,
      orcid: orcidHref ? orcidHref.trim().slice(0, 180) : null,
    });
  }

  // Fallback meta authors
  if (authors.length === 0) {
    const metaAuthors = [...html.matchAll(/<meta\s+name="citation_author"\s+content="([^"]+)"/gi)].map(
      (m) => decodeHtml(m[1]).trim()
    );
    for (const fullName of metaAuthors) {
      if (fullName) authors.push({ fullName, affiliation: null, orcid: null });
    }
  }

  const doiRaw =
    getMeta("citation_doi") ||
    stripTags(html.match(/<section class="item doi">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || "");
  const doi = doiRaw
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .trim()
    .slice(0, 240) || null;

  // Keywords
  const kwRaw = stripTags(
    html.match(/<section class="item keywords">[\s\S]*?<span class="value">([\s\S]*?)<\/span>/i)?.[1] || ""
  );
  const metaKws = [...html.matchAll(/<meta\s+name="citation_keywords"\s+content="([^"]+)"/gi)].map(
    (m) => decodeHtml(m[1]).trim()
  );
  const keywords = kwRaw
    ? kwRaw
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : metaKws;

  // Abstract
  const absHtml =
    html.match(/<section class="item abstract">([\s\S]*?)<\/section>/i)?.[1] || "";
  const absParagraphs = [...absHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripTags(m[1]))
    .filter(Boolean);
  const abstract =
    (absParagraphs.length > 0
      ? absParagraphs.join("\n\n")
      : stripTags(absHtml.replace(/<h2[^>]*>[\s\S]*?<\/h2>/i, ""))) ||
    getMeta("citation_abstract") ||
    `Published article (${title}).`;

  // References
  const refsHtml =
    html.match(/<section class="item references">[\s\S]*?<div class="value">([\s\S]*?)<\/div>/i)?.[1] || "";
  const references: Array<{ rawText: string; doiUrl: string | null }> = [];
  for (const pMatch of refsHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const rawText = stripTags(pMatch[1]);
    if (!rawText) continue;
    const doiUrl = rawText.match(/https?:\/\/[^\s]+/i)?.[0] || null;
    references.push({ rawText, doiUrl: doiUrl ? doiUrl.slice(0, 500) : null });
  }
  if (references.length === 0) {
    for (const m of html.matchAll(/<meta\s+name="citation_reference"\s+content="([^"]+)"/gi)) {
      const rawText = decodeHtml(m[1]).trim();
      if (rawText) {
        const doiUrl = rawText.match(/https?:\/\/[^\s]+/i)?.[0] || null;
        references.push({ rawText, doiUrl: doiUrl ? doiUrl.slice(0, 500) : null });
      }
    }
  }

  // Published date
  const pubRaw =
    html.match(/<div class="item published">[\s\S]*?<span>\s*(\d{4}-\d{2}-\d{2})\s*<\/span>/i)?.[1] ||
    getMeta("citation_date").replace(/\//g, "-");
  const publishedAt = pubRaw && !Number.isNaN(new Date(pubRaw).getTime()) ? new Date(pubRaw) : null;

  // Pages
  const firstPage = getMeta("citation_firstpage");
  const lastPage = getMeta("citation_lastpage");
  const pages =
    firstPage && lastPage
      ? `${firstPage}-${lastPage}`
      : firstPage || fallbackPages || null;

  // Direct PDF Galley URL
  const pdfMetaUrl = getMeta("citation_pdf_url");
  const galleyViewHref = html.match(/class="obj_galley_link pdf"\s+href="([^"]+)"/i)?.[1] || "";
  let sourcePdfUrl: string | null = pdfMetaUrl || null;
  if (!sourcePdfUrl && galleyViewHref) {
    sourcePdfUrl = galleyViewHref.replace("/article/view/", "/article/download/");
  }
  if (sourcePdfUrl && sourcePdfUrl.startsWith("http://")) {
    sourcePdfUrl = sourcePdfUrl.replace("http://", "https://");
  }
  if (sourcePdfUrl) {
    sourcePdfUrl = sourcePdfUrl.replace(
      "https://journal.scadindependent.org/",
      "https://www.journal.scadindependent.org/"
    );
  }

  return {
    sourceId: sourceArticleId,
    title,
    abstract,
    keywords: JSON.stringify(keywords),
    doi,
    pages,
    publishedAt,
    authors,
    references,
    sourcePdfUrl,
  };
}

async function main() {
  const downloadAll = process.argv.includes("--download-all-pdfs");
  console.log(`[sync-live] Fetching archive index from ${BASE_LIVE}/issue/archive ...`);

  const editor = await prisma.user.findFirst({
    where: { role: { in: ["EDITOR_IN_CHIEF", "ADMIN"] } },
  });

  // Remove old synthetic companion articles (keep flagship Article ID 7 & any editor-created drafts)
  const deletedSynthetics = await prisma.article.deleteMany({
    where: {
      doi: { in: SYNTHETIC_PLACEHOLDER_DOIS },
      NOT: { id: 7 },
    },
  });
  console.log(`[sync-live] Cleaned ${deletedSynthetics.count} synthetic companion placeholders (Article ID 7 preserved).`);

  // 1. Fetch archive page
  const archHtml = await fetchText(`${BASE_LIVE}/issue/archive`);
  const ulBlock = archHtml.match(/<ul class="issues_archive">([\s\S]*?)<\/ul>/i)?.[1] || "";
  const issueStubs: ScrapedIssueStub[] = [];

  for (const liMatch of ulBlock.matchAll(/<li>([\s\S]*?)<\/li>/gi)) {
    const li = liMatch[1];
    const urlMatch = li.match(/href="([^"]*issue\/view\/(\d+))"/i);
    const seriesText = stripTags(li.match(/class="series"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || "");
    const parsedVol = parseIssueSeries(seriesText);
    if (!urlMatch || !parsedVol) continue;
    issueStubs.push({
      sourceIssueId: Number(urlMatch[2]),
      url: urlMatch[1],
      ...parsedVol,
      title: `Vol. ${parsedVol.volume} No. ${parsedVol.number} (${parsedVol.year}): Jurnal Ilmiah Peuradeun`,
      publishedAt: null,
      articles: [],
    });
  }

  console.log(`[sync-live] Found ${issueStubs.length} issues on live Peuradeun archive.`);

  // 2. Fetch each issue page concurrently to collect issue publishedAt + article URLs
  await mapConcurrent(issueStubs, 10, async (stub) => {
    const issHtml = await fetchText(stub.url);
    const pubDateStr = issHtml.match(
      /<div class="published">[\s\S]*?<span class="value">\s*(\d{4}-\d{2}-\d{2})\s*<\/span>/i
    )?.[1];
    stub.publishedAt = pubDateStr
      ? new Date(`${pubDateStr}T00:00:00.000Z`)
      : new Date(`${stub.year}-${stub.number === 1 ? "01" : stub.number === 2 ? "05" : "09"}-28T00:00:00.000Z`);

    const seenArticleIds = new Set<number>();
    for (const artBlock of issHtml.split('<div class="obj_article_summary">').slice(1)) {
      const aMatch = artBlock.match(/href="(https?:\/\/[^"]*article\/view\/(\d+))"/i);
      if (!aMatch) continue;
      const sourceArticleId = Number(aMatch[2]);
      if (seenArticleIds.has(sourceArticleId)) continue;
      seenArticleIds.add(sourceArticleId);

      const pagesText = stripTags(artBlock.match(/<div class="pages">([\s\S]*?)<\/div>/i)?.[1] || "") || null;
      const pdfGalleyUrl =
        artBlock.match(/class="obj_galley_link pdf"\s+href="([^"]+)"/i)?.[1] || null;
      stub.articles.push({
        sourceArticleId,
        url: aMatch[1],
        pdfGalleyViewUrl: pdfGalleyUrl,
        pages: pagesText,
      });
    }
  });

  // Upsert all 39 issues (mapping Vol 14 No 3 / No 2 / No 1 / Vol 13 No 3 cleanly)
  const issueIdMap = new Map<number, number>();
  for (let i = 0; i < issueStubs.length; i++) {
    const s = issueStubs[i];
    const isCurrent = i === 0;
    if (isCurrent) {
      await prisma.issue.updateMany({ data: { isCurrent: false } });
    }

    const existing = await prisma.issue.findFirst({
      where: {
        OR: [
          { sourceId: s.sourceIssueId },
          { volume: s.volume, number: s.number, year: s.year },
        ],
      },
    });

    const record = existing
      ? await prisma.issue.update({
          where: { id: existing.id },
          data: {
            sourceId: s.sourceIssueId,
            title: s.title,
            publishedAt: s.publishedAt,
            isPublished: true,
            isCurrent,
          },
        })
      : await prisma.issue.create({
          data: {
            sourceId: s.sourceIssueId,
            volume: s.volume,
            number: s.number,
            year: s.year,
            title: s.title,
            coverImage: "/images/peuradeun/journal-cover.jpg",
            publishedAt: s.publishedAt,
            isPublished: true,
            isCurrent,
          },
        });
    issueIdMap.set(s.sourceIssueId, record.id);
  }

  // Ensure flagship seed manuscript Article ID 7 stays linked to Vol. 14 No. 3 (2026)
  const currentIssueId = issueIdMap.get(issueStubs[0].sourceIssueId);
  if (currentIssueId) {
    await prisma.article.updateMany({
      where: { doi: "10.26811/jip.v14i3.2211" },
      data: { issueId: currentIssueId },
    });
  }

  // Flatten article tasks across all issues
  const allTasks = issueStubs.flatMap((stub, issueIdx) =>
    stub.articles.map((art) => ({
      stub,
      issueIdx,
      localIssueId: issueIdMap.get(stub.sourceIssueId)!,
      art,
    }))
  );
  console.log(`[sync-live] Scraping ${allTasks.length} live articles across ${issueStubs.length} issues...`);

  let syncedArticles = 0;
  let downloadedPdfs = 0;

  await mapConcurrent(allTasks, 12, async (task, idx) => {
    try {
      const html = await fetchText(task.art.url);
      const parsed = parseArticleDetailsHtml(html, task.art.sourceArticleId, task.art.pages);
      if (!parsed.title) return;

      const fallbackSourcePdf = task.art.pdfGalleyViewUrl
        ? task.art.pdfGalleyViewUrl
            .replace("/article/view/", "/article/download/")
            .replace("https://journal.scadindependent.org/", "https://www.journal.scadindependent.org/")
        : null;
      const sourcePdfUrl = parsed.sourcePdfUrl || fallbackSourcePdf;

      const existingArt = await prisma.article.findFirst({
        where: { sourceId: parsed.sourceId },
        include: { galleys: true },
      });

      const publishedAt = parsed.publishedAt || task.stub.publishedAt || new Date();
      let articleId: number;

      if (existingArt) {
        articleId = existingArt.id;
        await prisma.article.update({
          where: { id: articleId },
          data: {
            issueId: task.localIssueId,
            title: parsed.title,
            abstract: parsed.abstract,
            keywords: parsed.keywords,
            doi: parsed.doi,
            pages: parsed.pages,
            publishedAt,
            status: "PUBLISHED",
          },
        });
        await prisma.articleAuthor.deleteMany({ where: { articleId } });
        await prisma.citationReference.deleteMany({ where: { articleId } });
      } else {
        const created = await prisma.article.create({
          data: {
            sourceId: parsed.sourceId,
            issueId: task.localIssueId,
            submitterId: editor?.id || null,
            section: "Articles",
            title: parsed.title,
            abstract: parsed.abstract,
            keywords: parsed.keywords,
            doi: parsed.doi,
            pages: parsed.pages,
            publishedAt,
            acceptedAt: publishedAt,
            receivedAt: publishedAt,
            status: "PUBLISHED",
            submissionStep: 5,
            checklistAccepted: true,
            copyrightAccepted: true,
            fullTextIndex: `${parsed.title}\n${parsed.authors.map((a) => `${a.fullName} ${a.affiliation || ""}`).join("\n")}\n${parsed.abstract}`,
          },
        });
        articleId = created.id;
      }

      if (parsed.authors.length > 0) {
        await prisma.articleAuthor.createMany({
          data: parsed.authors.map((a, aIdx) => ({
            articleId,
            order: aIdx + 1,
            fullName: a.fullName,
            affiliation: a.affiliation,
            orcid: a.orcid,
            isCorresponding: aIdx === 0,
            userGroup: "Author",
          })),
        });
      }

      if (parsed.references.length > 0) {
        await prisma.citationReference.createMany({
          data: parsed.references.map((r, rIdx) => ({
            articleId,
            order: rIdx + 1,
            rawText: r.rawText,
            doiUrl: r.doiUrl,
          })),
        });
      }

      // Eagerly download real full-text multi-page PDFs for top 4 recent issues (120+ articles) or all if flag passed
      const shouldEagerDownload = downloadAll || task.issueIdx < 4;
      const existingGalley = existingArt?.galleys.find((g) => g.type === "PDF");

      let filePath = existingGalley?.filePath || null;
      let fileName = existingGalley?.fileName || `jip-source-${parsed.sourceId}.pdf`;
      let fileSize = existingGalley?.fileSize || 0;
      let pageCount = existingGalley?.pageCount || 0;

      if (shouldEagerDownload && sourcePdfUrl && (!filePath || fileSize === 0)) {
        try {
          const pdfRes = await fetch(sourcePdfUrl, { signal: AbortSignal.timeout(25_000) });
          if (pdfRes.ok) {
            const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
            if (isPdfMagicBytes(pdfBuf)) {
              fileName = `jip-v${task.stub.volume}i${task.stub.number}-art-${parsed.sourceId}.pdf`;
              filePath = saveStorageFile("galleys", fileName, pdfBuf);
              fileSize = pdfBuf.length;
              try {
                const doc = await PDFDocument.load(pdfBuf, { ignoreEncryption: true });
                pageCount = doc.getPageCount();
              } catch {
                // ignore
              }
              if (task.issueIdx === 0) {
                try {
                  const inspected = await inspectPdfBuffer(pdfBuf);
                  if (inspected.fullText) {
                    await prisma.article.update({
                      where: { id: articleId },
                      data: { fullTextIndex: inspected.fullText.slice(0, 120000) },
                    });
                  }
                } catch {
                  // ignore
                }
              }
              downloadedPdfs++;
            }
          }
        } catch {
          // Proxy fallback in /api/galleys/[id]/file will cache on demand if live download timed out
        }
      }

      if (sourcePdfUrl || filePath) {
        if (existingGalley) {
          await prisma.articleGalley.update({
            where: { id: existingGalley.id },
            data: {
              label: "FULL PDF",
              type: "PDF",
              filePath,
              fileName,
              sourcePdfUrl,
              fileSize,
              pageCount,
              isStamped: true,
            },
          });
        } else {
          await prisma.articleGalley.create({
            data: {
              articleId,
              label: "FULL PDF",
              type: "PDF",
              filePath,
              fileName,
              sourcePdfUrl,
              fileSize,
              pageCount,
              isStamped: true,
            },
          });
        }
      }

      syncedArticles++;
      if ((idx + 1) % 50 === 0) {
        console.log(`[sync-live] Progress: ${idx + 1}/${allTasks.length} processed (${downloadedPdfs} PDFs cached locally)...`);
      }
    } catch (err) {
      console.warn(`[sync-live] Skip article ${task.art.sourceArticleId}:`, err instanceof Error ? err.message : err);
    }
  });

  const [finalIssues, finalArticles, finalGalleys, finalRefs] = await Promise.all([
    prisma.issue.count(),
    prisma.article.count(),
    prisma.articleGalley.count(),
    prisma.citationReference.count(),
  ]);

  console.log(
    `[sync-live] Completed! Synced ${syncedArticles} live articles, cached ${downloadedPdfs} new PDFs locally. Totals -> Issues: ${finalIssues}, Articles: ${finalArticles}, Galleys: ${finalGalleys}, References: ${finalRefs}`
  );
}

main()
  .catch((err) => {
    console.error("[sync-live] FAILED:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
