import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { load } from "cheerio";
import { prisma } from "./prisma";
import { compressImageToWebp } from "./image-compressor";
import { buildHostFallbackUrls, formatDetailedNetworkError, resilientFetch } from "./resilient-fetch";
import { ensureStorageDirs, SYNCED_COVERS_DIR } from "./storage";
import { BASE_PATH } from "./ojs-constants";

dns.setDefaultResultOrder("ipv4first");

const MAX_SYNC_LOGS = 300;
const POLITE_DELAY_MS = 1750;
const CONCURRENCY_LIMIT = 1;
const LOCK_STALE_MS = 15 * 60 * 1000;
const MAX_COVER_RAW_BYTES = 5 * 1024 * 1024;

export function getUpstreamBaseUrl(): string {
  return (
    process.env.UPSTREAM_BASE_URL ||
    "https://journal.scadindependent.org/index.php/jipeuradeun"
  ).replace(/\/+$/, "");
}

export function rewriteUpstreamHtmlLinks(html: string): string {
  if (!html) return html;
  return html
    .replace(
      /https?:\/\/(?:www\.)?journal\.scadindependent\.org\/index\.php\/jipeuradeun/gi,
      BASE_PATH
    )
    .replace(/https?:\/\/(?:www\.)?journal\.scadindependent\.org\/?/gi, `${BASE_PATH}/`);
}

function normalizeUpstreamPdfUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let url = raw.trim();
  if (!url) return null;
  if (url.includes("/article/view/")) {
    url = url.replace("/article/view/", "/article/download/");
  }
  if (url.startsWith("http://journal.scadindependent.org") || url.startsWith("http://www.journal.scadindependent.org")) {
    url = url.replace("http://", "https://");
  }
  if (url.startsWith("https://www.journal.scadindependent.org/")) {
    url = url.replace("https://www.journal.scadindependent.org/", "https://journal.scadindependent.org/");
  }
  return url.slice(0, 490);
}

function politeDelay(ms = POLITE_DELAY_MS) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchUpstreamText(url: string, retries = 3): Promise<{ text: string; resolvedUrl: string }> {
  const res = await resilientFetch(url, {
    maxRetries: retries,
    maxBytes: 8 * 1024 * 1024,
  });
  await politeDelay();
  return {
    text: res.body.toString("utf8"),
    resolvedUrl: res.url,
  };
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

function isImageMagicValid(buf: Buffer): "jpg" | "png" | "webp" | "gif" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf.subarray(0, 6).toString("ascii").startsWith("GIF8")) return "gif";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

async function syncCompressedIssueCover(
  coverUrl: string | null | undefined,
  upstreamIssueId: string
): Promise<string | null> {
  if (!coverUrl) return null;
  ensureStorageDirs();

  const webpDest = path.join(SYNCED_COVERS_DIR, `issue-${upstreamIssueId}.webp`);
  if (fs.existsSync(webpDest)) {
    return `/uploads/synced/covers/issue-${upstreamIssueId}.webp`;
  }

  try {
    const res = await resilientFetch(coverUrl, {
      accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
      maxRetries: 2,
      maxBytes: MAX_COVER_RAW_BYTES,
    });
    const rawBuf = res.body;
    const ext = isImageMagicValid(rawBuf);
    if (!ext || ext === "gif") return null;

    const compressed = await compressImageToWebp(rawBuf, {
      maxWidth: 700,
      targetMaxBytes: 98 * 1024,
      initialBytes: rawBuf.length,
    });
    await fs.promises.writeFile(webpDest, compressed.buffer);
    await politeDelay(250);
    return `/uploads/synced/covers/issue-${upstreamIssueId}.webp`;
  } catch {
    return null;
  }
}

function parseVolNumYear(rawTitle: string): { volume: number; number: number; year: number } | null {
  const m = rawTitle.match(/Vol\.?\s*(\d+)\s*No\.?\s*(\d+)\s*\((\d{4})\)/i);
  if (!m) return null;
  return { volume: Number(m[1]), number: Number(m[2]), year: Number(m[3]) };
}

interface ParsedIssueToc {
  upstreamIssueId: string;
  url: string;
  title: string;
  volume: number;
  number: number;
  year: number;
  description: string | null;
  publishedAt: Date | null;
  coverUrl: string | null;
  sections: Array<{
    seq: number;
    title: string;
    articles: Array<{
      upstreamArticleId: string;
      url: string;
      pages: string | null;
      pdfGalleyViewUrl: string | null;
    }>;
  }>;
}

export function parseIssueTocHtml(
  html: string,
  issueUrl: string,
  fallbackId: string,
  fallbackVol?: { volume: number; number: number; year: number }
): ParsedIssueToc | null {
  const $ = load(html);
  const rawHeading =
    $("h1.page_title").first().text().trim() ||
    $(".current_issue_title").first().text().trim() ||
    $("title").text().split("|")[0]?.trim() ||
    "";

  const parsedNums = parseVolNumYear(rawHeading) || fallbackVol;
  if (!parsedNums) return null;

  const title = rawHeading.includes("Vol.")
    ? rawHeading
    : `Vol. ${parsedNums.volume} No. ${parsedNums.number} (${parsedNums.year}): Jurnal Ilmiah Peuradeun`;

  const pubStr = $(".obj_issue_toc .published .value").first().text().trim();
  const publishedAt =
    pubStr && !Number.isNaN(new Date(pubStr).getTime())
      ? new Date(`${pubStr.slice(0, 10)}T00:00:00.000Z`)
      : new Date(
          `${parsedNums.year}-${parsedNums.number === 1 ? "01" : parsedNums.number === 2 ? "05" : "09"}-28T00:00:00.000Z`
        );

  const coverUrlRaw = $(".obj_issue_toc .cover img").first().attr("src") || null;
  const coverUrl = coverUrlRaw ? new URL(coverUrlRaw, issueUrl).toString() : null;
  const description = $(".obj_issue_toc .description").first().text().trim() || null;

  const sections: ParsedIssueToc["sections"] = [];
  const sectionNodes = $(".obj_issue_toc .sections .section");

  const extractArticlesFromContainer = (container: ReturnType<typeof $>) => {
    const list: ParsedIssueToc["sections"][number]["articles"] = [];
    const seen = new Set<string>();
    container.find(".obj_article_summary").each((_, el) => {
      const card = $(el);
      const artHref = card.find(".title a").first().attr("href") || "";
      const idMatch = artHref.match(/article\/view\/(\d+)/i);
      if (!idMatch) return;
      const upstreamArticleId = idMatch[1];
      if (seen.has(upstreamArticleId)) return;
      seen.add(upstreamArticleId);

      const pages = card.find(".pages").first().text().trim() || null;
      const pdfGalleyViewUrl =
        card.find("a.obj_galley_link.pdf").first().attr("href") || null;
      list.push({
        upstreamArticleId,
        url: new URL(artHref, issueUrl).toString(),
        pages,
        pdfGalleyViewUrl: pdfGalleyViewUrl ? new URL(pdfGalleyViewUrl, issueUrl).toString() : null,
      });
    });
    return list;
  };

  if (sectionNodes.length > 0) {
    sectionNodes.each((idx, secEl) => {
      const sec = $(secEl);
      const secTitle = sec.find("h2, h3").first().text().trim() || "Articles";
      const arts = extractArticlesFromContainer(sec);
      if (arts.length > 0) {
        sections.push({ seq: idx + 1, title: secTitle, articles: arts });
      }
    });
  } else {
    const arts = extractArticlesFromContainer($(".obj_issue_toc"));
    if (arts.length > 0) {
      sections.push({ seq: 1, title: "Articles", articles: arts });
    }
  }

  return {
    upstreamIssueId: fallbackId,
    url: issueUrl,
    title,
    ...parsedNums,
    description,
    publishedAt,
    coverUrl,
    sections,
  };
}

export function parseArticleDetailHtml(
  html: string,
  upstreamArticleId: string,
  articleUrl: string,
  fallbackSection: string,
  fallbackPages: string | null
) {
  const $ = load(html);
  const metaContent = (name: string) =>
    $(`meta[name="${name}"]`).first().attr("content")?.trim() || "";

  const fullTitle =
    $(".obj_article_details .page_title, h1.page_title").first().text().trim() ||
    metaContent("citation_title");

  const section =
    $(".obj_article_details .section .value").first().text().trim() ||
    fallbackSection ||
    "Articles";

  const authors: Array<{ fullName: string; affiliation: string | null; orcid: string | null }> = [];
  $(".obj_article_details ul.authors > li").each((_, li) => {
    const node = $(li);
    const fullName = node.find(".name").first().text().replace(/\s+/g, " ").trim();
    if (!fullName) return;
    const affiliation = node.find(".affiliation").first().text().replace(/\s+/g, " ").trim() || null;
    const orcidHref = node.find(".orcid a").first().attr("href")?.trim() || null;
    authors.push({
      fullName: fullName.slice(0, 240),
      affiliation: affiliation ? affiliation.slice(0, 1000) : null,
      orcid: orcidHref ? orcidHref.slice(0, 180) : null,
    });
  });

  if (authors.length === 0) {
    const institutions = $(`meta[name="citation_author_institution"]`)
      .map((_, m) => $(m).attr("content")?.trim() || "")
      .get();
    const orcids = $(`meta[name="citation_author_orcid"]`)
      .map((_, m) => $(m).attr("content")?.trim() || "")
      .get();
    $(`meta[name="citation_author"]`).each((idx, m) => {
      const name = $(m).attr("content")?.trim();
      if (name) {
        authors.push({
          fullName: name.slice(0, 240),
          affiliation: institutions[idx] ? institutions[idx].slice(0, 1000) : null,
          orcid: orcids[idx] ? orcids[idx].slice(0, 180) : null,
        });
      }
    });
  }

  const doiRaw =
    metaContent("citation_doi") ||
    $(".obj_article_details section.item.doi .value a").first().text().trim();
  const doi =
    doiRaw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim().slice(0, 240) || null;

  const kwValueText = $(".obj_article_details section.item.keywords .value")
    .first()
    .text()
    .replace(/\s+/g, " ")
    .trim();
  const metaKeywords = $(`meta[name="citation_keywords"]`)
    .map((_, m) => $(m).attr("content")?.trim() || "")
    .get()
    .filter(Boolean);
  const keywordsList = kwValueText
    ? kwValueText
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : metaKeywords;

  const absSection = $(".obj_article_details section.item.abstract").first();
  const absParagraphs = absSection
    .find("p")
    .map((_, p) => $(p).text().replace(/\s+/g, " ").trim())
    .get()
    .filter(Boolean);
  const absClone = absSection.clone();
  absClone.find("h2").remove();
  const abstract =
    (absParagraphs.length > 0
      ? absParagraphs.join("\n\n")
      : absClone.text().replace(/\s+/g, " ").trim()) ||
    metaContent("citation_abstract") ||
    `Published article (${fullTitle}).`;

  const references: Array<{ rawText: string; doiUrl: string | null }> = [];
  $(".obj_article_details section.item.references .value p").each((_, p) => {
    const rawText = $(p).text().replace(/\s+/g, " ").trim();
    if (!rawText) return;
    const linkHref = $(p).find("a[href*='doi.org'], a[href^='http']").first().attr("href") || null;
    const textUrl = rawText.match(/https?:\/\/[^\s]+/i)?.[0] || null;
    const doiUrl = (linkHref || textUrl)?.slice(0, 500) || null;
    references.push({ rawText, doiUrl });
  });

  if (references.length === 0) {
    $(`meta[name="citation_reference"]`).each((_, m) => {
      const rawText = $(m).attr("content")?.trim();
      if (!rawText) return;
      const doiUrl = rawText.match(/https?:\/\/[^\s]+/i)?.[0]?.slice(0, 500) || null;
      references.push({ rawText, doiUrl });
    });
  }

  const pubDateRaw =
    $(".obj_article_details .item.published .value").first().text().trim() ||
    metaContent("citation_date").replace(/\//g, "-");
  const publishedAt =
    pubDateRaw && !Number.isNaN(new Date(pubDateRaw).getTime())
      ? new Date(`${pubDateRaw.slice(0, 10)}T00:00:00.000Z`)
      : null;

  const firstPage = metaContent("citation_firstpage");
  const lastPage = metaContent("citation_lastpage");
  const pages =
    firstPage && lastPage ? `${firstPage}-${lastPage}` : firstPage || fallbackPages || null;

  const pdfMeta = metaContent("citation_pdf_url");
  const galleyHref = $(".obj_article_details a.obj_galley_link.pdf").first().attr("href") || "";
  const upstreamPdfUrl = normalizeUpstreamPdfUrl(
    pdfMeta || (galleyHref ? new URL(galleyHref, articleUrl).toString() : null)
  );
  const galleyIdMatch = (upstreamPdfUrl || galleyHref).match(/article\/(?:view|download)\/\d+\/(\d+)/i);

  return {
    upstreamId: upstreamArticleId,
    upstreamUrl: articleUrl,
    title: fullTitle,
    section,
    abstract,
    keywords: JSON.stringify(keywordsList),
    doi,
    pages,
    publishedAt,
    authors,
    references,
    upstreamPdfUrl,
    upstreamGalleyId: galleyIdMatch ? galleyIdMatch[1] : `${upstreamArticleId}:pdf`,
  };
}

async function collectArchiveIssues(
  upstreamBase: string,
  mode: "INCREMENTAL" | "FULL",
  partialErrors: string[]
) {
  const discovered: Array<{
    upstreamIssueId: string;
    url: string;
    volNums?: { volume: number; number: number; year: number };
  }> = [];
  const seenIds = new Set<string>();
  let activeBase = buildHostFallbackUrls(upstreamBase)[0] || upstreamBase;

  // Always check Current Issue first
  let currentErrMsg: string | null = null;
  try {
    const curFetch = await fetchUpstreamText(`${activeBase}/issue/current`);
    try {
      const u = new URL(curFetch.resolvedUrl);
      const baseOrigin = new URL(activeBase);
      if (u.hostname !== baseOrigin.hostname) {
        activeBase = activeBase.replace(baseOrigin.origin, u.origin);
      }
    } catch {
      // ignore URL adjustment
    }

    const $cur = load(curFetch.text);
    const curSelfLink =
      $cur('link[rel="canonical"]').attr("href") ||
      $cur('a[href*="issue/view/"]').first().attr("href") ||
      "";
    const m = curSelfLink.match(/issue\/view\/(\d+)/i);
    if (m) {
      seenIds.add(m[1]);
      discovered.push({
        upstreamIssueId: m[1],
        url: `${activeBase}/issue/view/${m[1]}`,
        volNums: parseVolNumYear($cur("h1.page_title").first().text()) || undefined,
      });
    }
  } catch (err) {
    currentErrMsg = formatDetailedNetworkError(err, `${activeBase}/issue/current`);
    if (/ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|Socket timeout/i.test(currentErrMsg)) {
      throw new Error(currentErrMsg);
    }
    partialErrors.push(currentErrMsg);
  }

  const maxArchivePages = mode === "FULL" ? 15 : 1;
  for (let pageNum = 1; pageNum <= maxArchivePages; pageNum++) {
    const url =
      pageNum === 1 ? `${activeBase}/issue/archive` : `${activeBase}/issue/archive/${pageNum}`;
    try {
      const pageFetch = await fetchUpstreamText(url);
      const $ = load(pageFetch.text);
      let foundOnPage = 0;

      $(".issues_archive > li").each((_, li) => {
        const a = $(li).find('a[href*="issue/view/"]').first();
        const href = a.attr("href") || "";
        const idMatch = href.match(/issue\/view\/(\d+)/i);
        if (!idMatch) return;
        foundOnPage++;
        if (seenIds.has(idMatch[1])) return;
        seenIds.add(idMatch[1]);
        const series = $(li).find(".series").first().text().trim() || a.text().trim();
        discovered.push({
          upstreamIssueId: idMatch[1],
          url: new URL(href, pageFetch.resolvedUrl).toString(),
          volNums: parseVolNumYear(series) || undefined,
        });
      });

      const hasNext =
        $(".cmp_pagination .next a, .cmp_pagination a.next").length > 0 ||
        $(`.cmp_pagination a[href$="/issue/archive/${pageNum + 1}"]`).length > 0;
      if (!hasNext || foundOnPage === 0) break;
    } catch (err) {
      const diag = formatDetailedNetworkError(err, url);
      if (discovered.length === 0 && pageNum === 1) {
        throw new Error(currentErrMsg ? `${currentErrMsg} | ${diag}` : diag);
      }
      partialErrors.push(diag);
      break;
    }
  }

  // Incremental sync checks current + newest page-1 issues efficiently (top 2 recent issues)
  if (mode === "INCREMENTAL") {
    return { activeBase, stubs: discovered.slice(0, 2) };
  }
  return { activeBase, stubs: discovered };
}

async function syncAnnouncements(upstreamBase: string, partialErrors: string[]): Promise<number> {
  let count = 0;
  const annUrl = `${upstreamBase}/announcement`;
  try {
    const res = await fetchUpstreamText(annUrl, 2);
    const $ = load(res.text);
    const items: Array<{
      upstreamId: string;
      upstreamUrl: string;
      title: string;
      summary: string | null;
      contentHtml: string;
      publishedAt: Date;
    }> = [];

    $(".cmp_announcements .obj_announcement_summary").each((idx, el) => {
      const node = $(el);
      const titleLink = node.find("h2 a, h3 a, .title a").first();
      const title = (titleLink.text() || node.find("h2, h3").first().text()).trim();
      if (!title) return;
      const href = titleLink.attr("href") || `${upstreamBase}/announcement`;
      const idMatch = href.match(/announcement\/view\/(\d+)/i);
      const upstreamId = idMatch ? idMatch[1] : `ann-${idx + 1}-${title.slice(0, 20)}`;
      const dateStr = node.find(".date").first().text().trim();
      const publishedAt =
        dateStr && !Number.isNaN(new Date(dateStr).getTime()) ? new Date(dateStr) : new Date();
      const summaryHtml = rewriteUpstreamHtmlLinks(
        node.find(".summary, .description").first().html() || `<p>${title}</p>`
      );
      const summary = node.find(".summary, .description").first().text().trim() || null;

      items.push({
        upstreamId,
        upstreamUrl: new URL(href, upstreamBase).toString(),
        title,
        summary,
        contentHtml: summaryHtml,
        publishedAt,
      });
    });

    const now = new Date();
    for (const item of items) {
      const existing = await prisma.announcement.findUnique({
        where: { upstreamId: item.upstreamId },
      });
      if (existing && existing.sourceOrigin === "LOCAL") continue;

      if (existing) {
        await prisma.announcement.update({
          where: { id: existing.id },
          data: {
            title: item.title,
            summary: item.summary,
            contentHtml: item.contentHtml,
            publishedAt: item.publishedAt,
            upstreamUrl: item.upstreamUrl,
            lastSyncedAt: now,
          },
        });
      } else {
        await prisma.announcement.create({
          data: {
            sourceOrigin: "UPSTREAM",
            upstreamId: item.upstreamId,
            upstreamUrl: item.upstreamUrl,
            lastSyncedAt: now,
            title: item.title,
            summary: item.summary,
            contentHtml: item.contentHtml,
            publishedAt: item.publishedAt,
            isPublished: true,
          },
        });
      }
      count++;
    }
  } catch (err) {
    partialErrors.push(formatDetailedNetworkError(err, annUrl));
  }
  return count;
}

const SYNCABLE_STATIC_SLUGS: Array<{ slug: string; category: string; fallbackTitle: string }> = [
  { slug: "about", category: "About", fallbackTitle: "About the Journal" },
  { slug: "profile", category: "About", fallbackTitle: "Journal Profile" },
  { slug: "about/editorialTeam", category: "About", fallbackTitle: "Editorial Team" },
  { slug: "reviewer", category: "About", fallbackTitle: "Reviewers" },
  { slug: "scope", category: "Policy", fallbackTitle: "Aims, Focus and Scope" },
  { slug: "policies", category: "Policy", fallbackTitle: "Editorial Policies" },
  { slug: "about/EditorialPolicies", category: "Policy", fallbackTitle: "Open Access & Copyright Policies" },
  { slug: "ethics", category: "Policy", fallbackTitle: "Publication Ethics" },
  { slug: "authorguidelines", category: "Guide", fallbackTitle: "Author Guidelines" },
  { slug: "about/submissions", category: "About", fallbackTitle: "Submissions" },
  { slug: "about/privacy", category: "About", fallbackTitle: "Privacy Statement" },
  { slug: "about/contact", category: "About", fallbackTitle: "Contact" },
  { slug: "indexed", category: "Policy", fallbackTitle: "Abstracting & Indexing" },
  { slug: "accredited", category: "About", fallbackTitle: "Sinta 1 Accreditation" },
  { slug: "plagiarism", category: "Policy", fallbackTitle: "Plagiarism Policy" },
  { slug: "GenAIPolicies", category: "Policy", fallbackTitle: "Generative AI Policies" },
  { slug: "archiving", category: "Policy", fallbackTitle: "Archiving Policy" },
  { slug: "repository", category: "Policy", fallbackTitle: "Repository Policy" },
  { slug: "charge", category: "Policy", fallbackTitle: "Participation Charge" },
  { slug: "integrity", category: "Workflow", fallbackTitle: "Editorial Integrity" },
  { slug: "workflow", category: "Workflow", fallbackTitle: "Editorial Workflow" },
  { slug: "reviewprocess", category: "Workflow", fallbackTitle: "Peer Review Process" },
  { slug: "publicationprocedure", category: "Workflow", fallbackTitle: "Publication Procedure" },
  { slug: "citationanalysis", category: "Guide", fallbackTitle: "Citation Analysis" },
  { slug: "becomeareviewer", category: "About", fallbackTitle: "Become a Reviewer" },
  { slug: "information/readers", category: "Information", fallbackTitle: "For Readers" },
  { slug: "information/authors", category: "Information", fallbackTitle: "For Authors" },
  { slug: "information/librarians", category: "Information", fallbackTitle: "For Librarians" },
];

async function syncStaticPages(upstreamBase: string, partialErrors: string[]): Promise<number> {
  let count = 0;
  await mapConcurrent(SYNCABLE_STATIC_SLUGS, CONCURRENCY_LIMIT, async (sp) => {
    const url = `${upstreamBase}/${sp.slug}`;
    try {
      const existing = await prisma.staticPage.findUnique({ where: { slug: sp.slug } });
      if (existing && existing.sourceOrigin === "LOCAL" && !existing.upstreamId && existing.contentHtml.includes("LOCAL_LOCKED")) {
        return;
      }

      const res = await fetchUpstreamText(url, 2);
      const $ = load(res.text);
      const mainHtml = $(".pkp_structure_main").first().html();
      if (!mainHtml || mainHtml.trim().length < 40) return;

      const title =
        $("h1.page_title").first().text().trim() ||
        $("title").text().split("|")[0]?.trim() ||
        sp.fallbackTitle;
      const rewrittenHtml = rewriteUpstreamHtmlLinks(mainHtml);
      const now = new Date();

      await prisma.staticPage.upsert({
        where: { slug: sp.slug },
        update: {
          title: title.slice(0, 490),
          category: sp.category,
          contentHtml: rewrittenHtml,
          sourceOrigin: "UPSTREAM",
          upstreamId: sp.slug,
          upstreamUrl: url,
          lastSyncedAt: now,
        },
        create: {
          slug: sp.slug,
          title: title.slice(0, 490),
          category: sp.category,
          contentHtml: rewrittenHtml,
          sourceOrigin: "UPSTREAM",
          upstreamId: sp.slug,
          upstreamUrl: url,
          lastSyncedAt: now,
        },
      });
      count++;
    } catch (err) {
      partialErrors.push(`Static(${sp.slug}): ${formatDetailedNetworkError(err, url)}`);
    }
  });
  return count;
}

async function pruneSyncLogs() {
  try {
    const total = await prisma.syncLog.count();
    if (total <= MAX_SYNC_LOGS) return;
    const cutoff = await prisma.syncLog.findMany({
      select: { id: true },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      skip: MAX_SYNC_LOGS - 1,
      take: 1,
    });
    if (cutoff[0]?.id) {
      await prisma.syncLog.deleteMany({ where: { id: { lt: cutoff[0].id } } });
    }
  } catch {
    // Non-fatal
  }
}

export async function runUpstreamSync(mode: "INCREMENTAL" | "FULL" = "INCREMENTAL") {
  const upstreamBase = getUpstreamBaseUrl();

  // Check active lock
  const activeRun = await prisma.syncLog.findFirst({
    where: { status: "RUNNING" },
    orderBy: { startedAt: "desc" },
  });
  if (activeRun) {
    const ageMs = Date.now() - new Date(activeRun.startedAt).getTime();
    if (ageMs < LOCK_STALE_MS) {
      return {
        ok: false,
        busy: true,
        error: "An upstream sync job is already in progress. Please wait until it completes.",
        syncLogId: activeRun.id,
      };
    }
    await prisma.syncLog.update({
      where: { id: activeRun.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        errorMessage: "Marked failed automatically after exceeding 15-minute lock timeout.",
      },
    });
  }

  const logRow = await prisma.syncLog.create({
    data: { mode, status: "RUNNING" },
  });

  let issuesAdded = 0;
  let issuesUpdated = 0;
  let articlesAdded = 0;
  let articlesUpdated = 0;
  let announcementsSynced = 0;
  let staticPagesSynced = 0;
  const partialErrors: string[] = [];

  try {
    const editor = await prisma.user.findFirst({
      where: { role: { in: ["EDITOR_IN_CHIEF", "ADMIN"] } },
      select: { id: true },
    });

    // 1. Collect issue list (auto-selects non-www or www working base)
    const { activeBase, stubs: issueStubs } = await collectArchiveIssues(
      upstreamBase,
      mode,
      partialErrors
    );
    if (issueStubs.length === 0) {
      throw new Error(`No issues returned by upstream (${activeBase}).`);
    }

    // 2. Parse each issue TOC & sections sequentially (concurrency = 1)
    const parsedIssues: ParsedIssueToc[] = [];
    await mapConcurrent(issueStubs, CONCURRENCY_LIMIT, async (stub) => {
      try {
        const tocFetch = await fetchUpstreamText(stub.url);
        const parsed = parseIssueTocHtml(
          tocFetch.text,
          tocFetch.resolvedUrl,
          stub.upstreamIssueId,
          stub.volNums
        );
        if (parsed) parsedIssues.push(parsed);
      } catch (err) {
        partialErrors.push(`Issue(${stub.upstreamIssueId}): ${formatDetailedNetworkError(err, stub.url)}`);
      }
    });

    // 3. Upsert UPSTREAM issues & sections safely (never touch LOCAL rows)
    const issueLocalIdMap = new Map<string, number>();
    const sectionLocalIdMap = new Map<string, number>();

    // Determine newest upstream issue
    const sortedParsed = [...parsedIssues].sort(
      (a, b) => b.year - a.year || b.volume - a.volume || b.number - a.number
    );
    const newestUpstreamId = sortedParsed[0]?.upstreamIssueId;

    for (const iss of sortedParsed) {
      const now = new Date();
      const existing = await prisma.issue.findFirst({
        where: {
          OR: [
            { upstreamId: iss.upstreamIssueId },
            { sourceId: Number(iss.upstreamIssueId) || -1 },
            { volume: iss.volume, number: iss.number, year: iss.year },
          ],
        },
      });

      if (existing && existing.sourceOrigin === "LOCAL" && !existing.upstreamId && !existing.sourceId) {
        // Respect locally created issues with identical numbers
        continue;
      }

      const syncedCoverPath = await syncCompressedIssueCover(iss.coverUrl, iss.upstreamIssueId);
      const isCurrent = iss.upstreamIssueId === newestUpstreamId;
      if (isCurrent) {
        await prisma.issue.updateMany({
          where: { sourceOrigin: "UPSTREAM" },
          data: { isCurrent: false },
        });
      }

      let localIssueId: number;
      if (existing) {
        const nextCover =
          syncedCoverPath ||
          (existing.coverImage && !/^https?:\/\//i.test(existing.coverImage)
            ? existing.coverImage
            : "/uploads/synced/theme/journal-cover.webp");
        const updated = await prisma.issue.update({
          where: { id: existing.id },
          data: {
            sourceOrigin: "UPSTREAM",
            sourceId: Number(iss.upstreamIssueId) || existing.sourceId,
            upstreamId: iss.upstreamIssueId,
            upstreamUrl: iss.url,
            lastSyncedAt: now,
            title: iss.title,
            description: iss.description ?? existing.description,
            coverImage: nextCover,
            publishedAt: iss.publishedAt,
            isPublished: true,
            isCurrent: isCurrent ? true : existing.isCurrent,
          },
        });
        localIssueId = updated.id;
        issuesUpdated++;
      } else {
        const created = await prisma.issue.create({
          data: {
            sourceOrigin: "UPSTREAM",
            sourceId: Number(iss.upstreamIssueId) || null,
            upstreamId: iss.upstreamIssueId,
            upstreamUrl: iss.url,
            lastSyncedAt: now,
            volume: iss.volume,
            number: iss.number,
            year: iss.year,
            title: iss.title,
            description: iss.description,
            coverImage: syncedCoverPath || "/uploads/synced/theme/journal-cover.webp",
            publishedAt: iss.publishedAt,
            isPublished: true,
            isCurrent,
          },
        });
        localIssueId = created.id;
        issuesAdded++;
      }

      issueLocalIdMap.set(iss.upstreamIssueId, localIssueId);

      // Sync Sections inside Issue
      for (const sec of iss.sections) {
        const secUpstreamId = `${iss.upstreamIssueId}:sec:${sec.seq}`;
        const existingSec = await prisma.section.findUnique({
          where: { upstreamId: secUpstreamId },
        });
        if (existingSec && existingSec.sourceOrigin === "LOCAL") continue;

        const secRecord = existingSec
          ? await prisma.section.update({
              where: { id: existingSec.id },
              data: {
                title: sec.title.slice(0, 240),
                seq: sec.seq,
                lastSyncedAt: now,
              },
            })
          : await prisma.section.create({
              data: {
                sourceOrigin: "UPSTREAM",
                upstreamId: secUpstreamId,
                upstreamUrl: iss.url,
                lastSyncedAt: now,
                issueId: localIssueId,
                title: sec.title.slice(0, 240),
                seq: sec.seq,
              },
            });
        sectionLocalIdMap.set(secUpstreamId, secRecord.id);
      }
    }

    // 4. Flatten article fetch queue & run rate-limited metadata-only upsert (NO mass PDF downloads!)
    const articleTasks = sortedParsed.flatMap((iss) =>
      iss.sections.flatMap((sec) =>
        sec.articles.map((art) => ({
          issue: iss,
          localIssueId: issueLocalIdMap.get(iss.upstreamIssueId)!,
          sectionTitle: sec.title,
          localSectionId: sectionLocalIdMap.get(`${iss.upstreamIssueId}:sec:${sec.seq}`) || null,
          art,
        }))
      )
    );

    let abortedRateLimit = false;
    await mapConcurrent(articleTasks, CONCURRENCY_LIMIT, async (task) => {
      if (!task.localIssueId || abortedRateLimit) return;
      try {
        const existingArt = await prisma.article.findFirst({
          where: {
            OR: [
              { upstreamId: task.art.upstreamArticleId },
              { sourceId: Number(task.art.upstreamArticleId) || -1 },
            ],
          },
          include: { galleys: true },
        });

        // STRICT NON-DESTRUCTIVE GUARD: never overwrite LOCAL submissions
        if (existingArt && existingArt.sourceOrigin === "LOCAL") {
          return;
        }

        // POLITE ANTI BAR-BAR GUARD: in INCREMENTAL mode, skip already-complete UPSTREAM articles
        if (
          mode === "INCREMENTAL" &&
          existingArt &&
          existingArt.sourceOrigin === "UPSTREAM" &&
          existingArt.abstract &&
          existingArt.abstract.length > 20 &&
          existingArt.galleys.length > 0 &&
          existingArt.lastSyncedAt
        ) {
          return;
        }

        const artFetch = await fetchUpstreamText(task.art.url);
        const parsed = parseArticleDetailHtml(
          artFetch.text,
          task.art.upstreamArticleId,
          artFetch.resolvedUrl,
          task.sectionTitle,
          task.art.pages
        );
        if (!parsed.title) return;

        const now = new Date();
        const publishedAt = parsed.publishedAt || task.issue.publishedAt || now;
        const searchableSummary = `${parsed.title}\n${parsed.authors
          .map((a) => `${a.fullName} ${a.affiliation || ""}`)
          .join("\n")}\n${parsed.abstract}`.slice(0, 120000);

        let localArticleId: number;
        if (existingArt) {
          localArticleId = existingArt.id;
          await prisma.article.update({
            where: { id: localArticleId },
            data: {
              sourceOrigin: "UPSTREAM",
              sourceId: Number(parsed.upstreamId) || existingArt.sourceId,
              upstreamId: parsed.upstreamId,
              upstreamUrl: parsed.upstreamUrl,
              lastSyncedAt: now,
              issueId: task.localIssueId,
              sectionId: task.localSectionId,
              section: parsed.section,
              title: parsed.title,
              abstract: parsed.abstract,
              keywords: parsed.keywords,
              doi: parsed.doi,
              pages: parsed.pages || task.art.pages,
              publishedAt,
              status: "PUBLISHED",
              fullTextIndex: existingArt.fullTextIndex || searchableSummary,
            },
          });
          await prisma.articleAuthor.deleteMany({ where: { articleId: localArticleId } });
          await prisma.citationReference.deleteMany({ where: { articleId: localArticleId } });
          articlesUpdated++;
        } else {
          const created = await prisma.article.create({
            data: {
              sourceOrigin: "UPSTREAM",
              sourceId: Number(parsed.upstreamId) || null,
              upstreamId: parsed.upstreamId,
              upstreamUrl: parsed.upstreamUrl,
              lastSyncedAt: now,
              issueId: task.localIssueId,
              sectionId: task.localSectionId,
              submitterId: editor?.id || null,
              section: parsed.section,
              title: parsed.title,
              abstract: parsed.abstract,
              keywords: parsed.keywords,
              doi: parsed.doi,
              pages: parsed.pages || task.art.pages,
              publishedAt,
              acceptedAt: publishedAt,
              receivedAt: publishedAt,
              status: "PUBLISHED",
              submissionStep: 5,
              checklistAccepted: true,
              copyrightAccepted: true,
              fullTextIndex: searchableSummary,
            },
          });
          localArticleId = created.id;
          articlesAdded++;
        }

        if (parsed.authors.length > 0) {
          await prisma.articleAuthor.createMany({
            data: parsed.authors.map((a, idx) => ({
              articleId: localArticleId,
              order: idx + 1,
              fullName: a.fullName,
              affiliation: a.affiliation,
              orcid: a.orcid,
              isCorresponding: idx === 0,
              userGroup: "Author",
            })),
          });
        }

        if (parsed.references.length > 0) {
          await prisma.citationReference.createMany({
            data: parsed.references.map((r, idx) => ({
              articleId: localArticleId,
              order: idx + 1,
              rawText: r.rawText,
              doiUrl: r.doiUrl,
            })),
          });
        }

        // Only link metadata/upstreamPdfUrl on ArticleGalley; NEVER bulk-download PDF files here
        if (parsed.upstreamPdfUrl) {
          const existingPdfGalley = existingArt?.galleys.find((g) => g.type === "PDF");
          if (existingPdfGalley) {
            if (existingPdfGalley.sourceOrigin !== "LOCAL") {
              await prisma.articleGalley.update({
                where: { id: existingPdfGalley.id },
                data: {
                  sourceOrigin: "UPSTREAM",
                  upstreamId: parsed.upstreamGalleyId,
                  upstreamUrl: task.art.pdfGalleyViewUrl || parsed.upstreamUrl,
                  upstreamPdfUrl: parsed.upstreamPdfUrl,
                  sourcePdfUrl: parsed.upstreamPdfUrl,
                  lastSyncedAt: now,
                  fileName:
                    existingPdfGalley.fileName ||
                    `jip-v${task.issue.volume}i${task.issue.number}-art-${parsed.upstreamId}.pdf`,
                },
              });
            }
          } else {
            await prisma.articleGalley.create({
              data: {
                sourceOrigin: "UPSTREAM",
                upstreamId: parsed.upstreamGalleyId,
                upstreamUrl: task.art.pdfGalleyViewUrl || parsed.upstreamUrl,
                upstreamPdfUrl: parsed.upstreamPdfUrl,
                sourcePdfUrl: parsed.upstreamPdfUrl,
                lastSyncedAt: now,
                articleId: localArticleId,
                label: "FULL PDF",
                type: "PDF",
                fileName: `jip-v${task.issue.volume}i${task.issue.number}-art-${parsed.upstreamId}.pdf`,
                isStamped: true,
              },
            });
          }
        }
      } catch (err) {
        const diag = formatDetailedNetworkError(err, task.art.url);
        partialErrors.push(`Art(${task.art.upstreamArticleId}): ${diag}`);
        if (/HTTP (429|503)\b/i.test(diag)) {
          abortedRateLimit = true;
        }
      }
    });

    // 5. Announcements & Static Pages
    announcementsSynced = await syncAnnouncements(activeBase, partialErrors);
    if (mode === "FULL") {
      staticPagesSynced = await syncStaticPages(activeBase, partialErrors);
    }

    const totalChanges =
      issuesAdded +
      issuesUpdated +
      articlesAdded +
      articlesUpdated +
      announcementsSynced +
      staticPagesSynced;
    const finalStatus =
      partialErrors.length > 0 && totalChanges > 0
        ? "PARTIAL_SUCCESS"
        : partialErrors.length > 0 && parsedIssues.length === 0
          ? "FAILED"
          : "SUCCESS";
    const partialSummary =
      partialErrors.length > 0
        ? `${partialErrors.length} partial error(s): ${partialErrors.slice(0, 3).join(" | ")}`.slice(
            0,
            1450
          )
        : null;

    const finished = await prisma.syncLog.update({
      where: { id: logRow.id },
      data: {
        status: finalStatus,
        finishedAt: new Date(),
        issuesAdded,
        issuesUpdated,
        articlesAdded,
        articlesUpdated,
        announcementsSynced,
        staticPagesSynced,
        errorMessage: partialSummary,
      },
    });
    await pruneSyncLogs();
    try {
      revalidatePath("/", "layout");
    } catch {
      // Non-Next CLI context
    }

    return { ok: finalStatus !== "FAILED", busy: false, syncLog: finished };
  } catch (err) {
    const msg = formatDetailedNetworkError(err, upstreamBase);
    const failed = await prisma.syncLog.update({
      where: { id: logRow.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        issuesAdded,
        issuesUpdated,
        articlesAdded,
        articlesUpdated,
        announcementsSynced,
        staticPagesSynced,
        errorMessage: msg.slice(0, 1500),
      },
    });
    await pruneSyncLogs();
    try {
      revalidatePath("/", "layout");
    } catch {
      // Non-Next CLI context
    }
    return { ok: false, busy: false, error: msg, syncLog: failed };
  }
}

const globalForAutoSync = globalThis as unknown as {
  __jipAutoSyncLastCheckMs?: number;
  __jipAutoSyncActive?: boolean;
};

/**
 * Lightweight non-blocking background auto-sync trigger checked on public homepage visits.
 * Triggered only when elapsed time exceeds AUTO_SYNC_INTERVAL_HOURS (default 6h) and locked by SyncLog mutex.
 */
export async function maybeTriggerBackgroundAutoSync(): Promise<void> {
  const intervalHours = Number(process.env.AUTO_SYNC_INTERVAL_HOURS || "6");
  if (!Number.isFinite(intervalHours) || intervalHours <= 0) return;

  const nowMs = Date.now();
  if (
    globalForAutoSync.__jipAutoSyncActive ||
    (globalForAutoSync.__jipAutoSyncLastCheckMs &&
      nowMs - globalForAutoSync.__jipAutoSyncLastCheckMs < 60_000)
  ) {
    return;
  }
  globalForAutoSync.__jipAutoSyncLastCheckMs = nowMs;

  try {
    const intervalMs = intervalHours * 3600 * 1000;
    const [activeRun, latestSync, latestSyncedIssue] = await Promise.all([
      prisma.syncLog.findFirst({ where: { status: "RUNNING" }, orderBy: { startedAt: "desc" } }),
      prisma.syncLog.findFirst({ orderBy: [{ startedAt: "desc" }, { id: "desc" }] }),
      prisma.issue.findFirst({
        where: { sourceOrigin: "UPSTREAM", lastSyncedAt: { not: null } },
        orderBy: { lastSyncedAt: "desc" },
        select: { lastSyncedAt: true },
      }),
    ]);

    if (activeRun && nowMs - new Date(activeRun.startedAt).getTime() < LOCK_STALE_MS) {
      return;
    }

    const lastActivityMs = Math.max(
      latestSync ? new Date(latestSync.startedAt).getTime() : 0,
      latestSyncedIssue?.lastSyncedAt ? new Date(latestSyncedIssue.lastSyncedAt).getTime() : 0
    );

    if (lastActivityMs > 0 && nowMs - lastActivityMs < intervalMs) {
      return;
    }

    globalForAutoSync.__jipAutoSyncActive = true;
    void runUpstreamSync("INCREMENTAL")
      .catch(() => {})
      .finally(() => {
        globalForAutoSync.__jipAutoSyncActive = false;
      });
  } catch {
    // Non-fatal check
  }
}
