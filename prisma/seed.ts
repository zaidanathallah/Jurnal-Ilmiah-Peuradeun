import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { hashPassword } from "../src/lib/auth";
import { inspectPdfBuffer, stampGalleyMetadata } from "../src/lib/pdf-engine";
import { saveStorageFile } from "../src/lib/storage";
import { JOURNAL_META } from "../src/lib/ojs-constants";

const prisma = new PrismaClient();

interface StaticPageSeed {
  slug: string;
  title: string;
  category: string;
  contentHtml: string;
}

function extractSeedAbstractAndKeywords(page1Text: string): {
  abstract: string;
  keywords: string[];
} {
  const absMatch = page1Text.match(/\bAbstract\s+([\s\S]*?)\s+Keywords:\s*([\s\S]*)$/i);
  if (!absMatch) {
    throw new Error("Could not locate Abstract / Keywords block on Page 1 of seed manuscript PDF.");
  }

  const rawAbstract = absMatch[1]
    .replace(/-\r?\n\s*/g, "-")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const rawKeywords = absMatch[2]
    .replace(/([A-Za-z])\r?\n([a-z])/g, "$1$2")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const keywords = rawKeywords
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  return { abstract: rawAbstract, keywords };
}

function extractSeedBibliography(pagesText: string[]): Array<{
  order: number;
  rawText: string;
  doiUrl: string | null;
}> {
  const tailPages = pagesText
    .slice(28)
    .map((page) =>
      page
        .split(/\r?\n/)
        .filter((line) => !/^\s*(\|\s*\d+|\d+\s*\|\s*)$/.test(line))
        .join("\n")
    )
    .join("\n");

  const bibIndex = tailPages.indexOf("Bibliography");
  if (bibIndex === -1) {
    throw new Error("Could not locate Bibliography section in pages 29-33 of seed PDF.");
  }

  let bibBody = tailPages.slice(bibIndex + "Bibliography".length).trim();
  bibBody = bibBody
    .replace(/-\s*\r?\n\s*(\d)/g, "-$1")
    .replace(/\\u2019/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/\s+\./g, ".")
    .replace(/Milojevi\s+ć/g, "Milojević")
    .replace(/Istra\s+ž\s+ivanja/g, "Istraživanja")
    .trim();

  const entries = bibBody
    .split(/(?<=https:\/\/doi\.org\/[^\s]+)\s+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  return entries.map((rawText, idx) => {
    const doiMatch = rawText.match(/(https:\/\/doi\.org\/[^\s]+)/i);
    return {
      order: idx + 1,
      rawText,
      doiUrl: doiMatch ? doiMatch[1].replace(/[.,;]+$/, "") : null,
    };
  });
}

async function createSampleArticlePdf(opts: {
  title: string;
  authors: string[];
  abstract: string;
  keywords: string[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const timesBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const timesRoman = await doc.embedFont(StandardFonts.TimesRoman);
  const timesItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);

  page.drawText("JURNAL ILMIAH PEURADEUN (The Indonesian Journal of the Social Sciences)", {
    x: 48,
    y: 785,
    size: 9.5,
    font: timesBold,
    color: rgb(0.059, 0.078, 0.714),
  });
  page.drawLine({
    start: { x: 48, y: 777 },
    end: { x: 547, y: 777 },
    thickness: 1,
    color: rgb(0.788, 0.635, 0.153),
  });

  // Wrap title
  const words = opts.title.split(/\s+/);
  let line = "";
  let y = 735;
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (candidate.length > 62) {
      page.drawText(line, { x: 48, y, size: 15, font: timesBold, color: rgb(0.11, 0.11, 0.17) });
      y -= 20;
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) {
    page.drawText(line, { x: 48, y, size: 15, font: timesBold, color: rgb(0.11, 0.11, 0.17) });
    y -= 26;
  }

  page.drawText(opts.authors.join(", "), {
    x: 48,
    y,
    size: 11,
    font: timesItalic,
    color: rgb(0.24, 0.24, 0.32),
  });
  y -= 28;

  page.drawText("Abstract", {
    x: 48,
    y,
    size: 11.5,
    font: timesBold,
    color: rgb(0.059, 0.078, 0.714),
  });
  y -= 18;

  const absWords = opts.abstract.split(/\s+/);
  let absLine = "";
  for (const w of absWords) {
    const candidate = absLine ? `${absLine} ${w}` : w;
    if (candidate.length > 88) {
      page.drawText(absLine, { x: 48, y, size: 10.5, font: timesRoman, color: rgb(0.15, 0.15, 0.2) });
      y -= 15;
      absLine = w;
    } else {
      absLine = candidate;
    }
  }
  if (absLine) {
    page.drawText(absLine, { x: 48, y, size: 10.5, font: timesRoman, color: rgb(0.15, 0.15, 0.2) });
    y -= 24;
  }

  page.drawText(`Keywords: ${opts.keywords.join(", ")}`, {
    x: 48,
    y: Math.max(y, 90),
    size: 10,
    font: timesItalic,
    color: rgb(0.24, 0.24, 0.32),
  });

  return doc.save();
}

async function seedUsers() {
  const demoPasswordSeed = process.env.SEED_DEMO_CREDENTIAL || "DemoPass";
  const editorEmail = (process.env.SEED_EDITOR_EMAIL || "editorjip@scadindependent.com").trim().toLowerCase();
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "adminjip@scadindependent.com").trim().toLowerCase();
  const reviewerEmail = (process.env.SEED_REVIEWER_EMAIL || "reviewerjip@scadindependent.com").trim().toLowerCase();
  const authorEmail = (process.env.SEED_AUTHOR_EMAIL || "authorjip@scadindependent.com").trim().toLowerCase();

  const users = [
    {
      email: editorEmail,
      username: "editor_demo",
      passwordHash: hashPassword(demoPasswordSeed === "DemoPass" ? "DemoEditor123!" : demoPasswordSeed),
      fullName: "Dr. Tabrani ZA, S.Pd.I., M.S.I., MA.",
      affiliation: "SCAD Independent, Aceh, Indonesia",
      country: "Indonesia",
      role: "EDITOR_IN_CHIEF",
      bio: "Editor-in-Chief of Jurnal Ilmiah Peuradeun (The Indonesian Journal of the Social Sciences).",
    },
    {
      email: adminEmail,
      username: "admin_demo",
      passwordHash: hashPassword(demoPasswordSeed === "DemoPass" ? "DemoAdmin123!" : demoPasswordSeed),
      fullName: "Ramzi Murziqin, S.HI., MA.",
      affiliation: "SCAD Independent, Banda Aceh, Indonesia",
      country: "Indonesia",
      role: "ADMIN",
      bio: "Journal Manager and Managing Editor handling OJS 3 editorial systems and publishing infrastructure.",
    },
    {
      email: reviewerEmail,
      username: "reviewer_demo",
      passwordHash: hashPassword(demoPasswordSeed === "DemoPass" ? "DemoReviewer123!" : demoPasswordSeed),
      fullName: "Prof. Dr. Reviewer Demo",
      affiliation: "Universiti Utara Malaysia Kedah, Malaysia",
      country: "Malaysia",
      role: "REVIEWER",
      bio: "Peer Reviewer specializing in Islamic economics, ASEAN institutional studies, and social sciences.",
    },
    {
      email: authorEmail,
      username: "author_demo",
      passwordHash: hashPassword(demoPasswordSeed === "DemoPass" ? "DemoAuthor123!" : demoPasswordSeed),
      fullName: "Arie Febriyansyah",
      affiliation: "Universiti Utara Malaysia Kedah, Malaysia",
      country: "Malaysia",
      role: "AUTHOR",
      bio: "Researcher focusing on Islamic banking financing, macroeconomics, and ASEAN economic growth.",
    },
  ];

  const recordMap: Record<string, string> = {};
  for (const u of users) {
    const row = await prisma.user.upsert({
      where: { username: u.username },
      update: {
        email: u.email,
        fullName: u.fullName,
        affiliation: u.affiliation,
        country: u.country,
        role: u.role,
        bio: u.bio,
        isActive: true,
      },
      create: u,
    });
    recordMap[u.role] = row.id;
  }
  return recordMap;
}

async function seedConfigAndStats() {
  const description =
    "Jurnal Ilmiah Peuradeun (JIP), The Indonesian Journal of the Social Sciences, is a peer-reviewed international academic journal published triannually (January, May, and September) by SCAD Independent, Indonesia. It is indexed in Scopus, Web of Science (ESCI), and accredited Sinta 1 under SK Dirjen Diktiristek No. 72/E/KPT/2024.";
  await prisma.journalConfig.upsert({
    where: { id: 1 },
    update: {
      title: JOURNAL_META.title,
      subtitle: JOURNAL_META.subtitle,
      acronym: JOURNAL_META.acronym,
      issnPrint: JOURNAL_META.issnPrint,
      issnOnline: JOURNAL_META.issnOnline,
      doiPrefix: JOURNAL_META.doiPrefix,
      editorInChief: JOURNAL_META.editorInChief,
      managingEditor: JOURNAL_META.managingEditor,
      publisher: JOURNAL_META.publisher,
      country: JOURNAL_META.country,
      frequency: JOURNAL_META.frequency,
      description,
      accreditation: JOURNAL_META.accreditation,
      licenseUrl: JOURNAL_META.licenseUrl,
      licenseName: JOURNAL_META.licenseName,
      submissionsOpen: true,
    },
    create: {
      id: 1,
      title: JOURNAL_META.title,
      subtitle: JOURNAL_META.subtitle,
      acronym: JOURNAL_META.acronym,
      issnPrint: JOURNAL_META.issnPrint,
      issnOnline: JOURNAL_META.issnOnline,
      doiPrefix: JOURNAL_META.doiPrefix,
      editorInChief: JOURNAL_META.editorInChief,
      managingEditor: JOURNAL_META.managingEditor,
      publisher: JOURNAL_META.publisher,
      country: JOURNAL_META.country,
      frequency: JOURNAL_META.frequency,
      description,
      accreditation: JOURNAL_META.accreditation,
      licenseUrl: JOURNAL_META.licenseUrl,
      licenseName: JOURNAL_META.licenseName,
      submissionsOpen: true,
    },
  });

  const countries = [
    { code: "ID", name: "Indonesia", flag: "🇮🇩", count: 7142 },
    { code: "US", name: "United States", flag: "🇺🇸", count: 1155 },
    { code: "MY", name: "Malaysia", flag: "🇲🇾", count: 400 },
    { code: "IN", name: "India", flag: "🇮🇳", count: 354 },
    { code: "PH", name: "Philippines", flag: "🇵🇭", count: 346 },
    { code: "FR", name: "France", flag: "🇫🇷", count: 123 },
    { code: "CN", name: "China", flag: "🇨🇳", count: 112 },
    { code: "SG", name: "Singapore", flag: "🇸🇬", count: 104 },
    { code: "GB", name: "United Kingdom", flag: "🇬🇧", count: 99 },
    { code: "DE", name: "Germany", flag: "🇩🇪", count: 95 },
    { code: "JP", name: "Japan", flag: "🇯🇵", count: 69 },
    { code: "TR", name: "Turkey", flag: "🇹🇷", count: 60 },
    { code: "NL", name: "Netherlands", flag: "🇳🇱", count: 51 },
    { code: "PL", name: "Poland", flag: "🇵🇱", count: 50 },
    { code: "TH", name: "Thailand", flag: "🇹🇭", count: 46 },
  ];

  await prisma.visitorStat.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      totalPageviews: 761583,
      uniqueVisitors: 412890,
      todayPageviews: 1842,
      monthPageviews: 46210,
      countriesJson: JSON.stringify(countries),
    },
  });
}

async function seedStaticPages() {
  const staticPath = path.join(process.cwd(), "prisma", "data", "static-pages.json");
  const pages = JSON.parse(fs.readFileSync(staticPath, "utf8")) as StaticPageSeed[];
  for (const page of pages) {
    await prisma.staticPage.upsert({
      where: { slug: page.slug },
      update: {
        title: page.title,
        category: page.category,
        contentHtml: page.contentHtml,
      },
      create: {
        slug: page.slug,
        title: page.title,
        category: page.category,
        contentHtml: page.contentHtml,
      },
    });
  }
  console.log(`[seed] Upserted ${pages.length} static editorial pages.`);
}

async function upsertIssue(data: {
  volume: number;
  number: number;
  year: number;
  title: string;
  description: string;
  publishedAt: Date;
  isCurrent: boolean;
}) {
  const existing = await prisma.issue.findFirst({
    where: { volume: data.volume, number: data.number, year: data.year },
  });
  if (existing) {
    return prisma.issue.update({
      where: { id: existing.id },
      data: {
        title: data.title,
        description: data.description,
        publishedAt: data.publishedAt,
        isPublished: true,
        isCurrent: data.isCurrent,
      },
    });
  }
  return prisma.issue.create({
    data: {
      volume: data.volume,
      number: data.number,
      year: data.year,
      title: data.title,
      description: data.description,
      coverImage: "/images/peuradeun/journal-cover.jpg",
      publishedAt: data.publishedAt,
      isPublished: true,
      isCurrent: data.isCurrent,
    },
  });
}

async function seedCompanionArticle(opts: {
  issueId: number;
  volume: number;
  number: number;
  year: number;
  monthLabel: string;
  publishedDate: string;
  submitterId: string;
  editorId: string;
  title: string;
  doi: string;
  pages: string;
  receivedAt: string;
  acceptedAt: string;
  publishedAt: string;
  abstract: string;
  keywords: string[];
  authors: Array<{
    fullName: string;
    affiliation: string;
    country: string;
    email?: string;
    isCorresponding?: boolean;
  }>;
  references: string[];
  views: number;
  downloads: number;
}) {
  const existing = await prisma.article.findFirst({
    where: { doi: opts.doi },
    include: { galleys: true },
  });
  if (existing && existing.galleys.length > 0) {
    return existing;
  }

  const rawPdf = await createSampleArticlePdf({
    title: opts.title,
    authors: opts.authors.map((a) => a.fullName),
    abstract: opts.abstract,
    keywords: opts.keywords,
  });

  const article = await prisma.article.create({
    data: {
      issueId: opts.issueId,
      submitterId: opts.submitterId,
      section: "Articles",
      title: opts.title,
      abstract: opts.abstract,
      keywords: JSON.stringify(opts.keywords),
      doi: opts.doi,
      pages: opts.pages,
      receivedAt: new Date(`${opts.receivedAt}T00:00:00.000Z`),
      acceptedAt: new Date(`${opts.acceptedAt}T00:00:00.000Z`),
      publishedAt: new Date(`${opts.publishedAt}T00:00:00.000Z`),
      status: "PUBLISHED",
      submissionStep: 5,
      checklistAccepted: true,
      copyrightAccepted: true,
      fullTextIndex: `${opts.title}\n${opts.authors.map((a) => `${a.fullName} ${a.affiliation}`).join("\n")}\n${opts.abstract}\n${opts.keywords.join(", ")}`,
      abstractViews: opts.views,
      pdfDownloads: opts.downloads,
      authors: {
        create: opts.authors.map((a, idx) => ({
          order: idx + 1,
          fullName: a.fullName,
          email: a.email || null,
          affiliation: a.affiliation,
          country: a.country,
          isCorresponding: Boolean(a.isCorresponding),
        })),
      },
      references: {
        create: opts.references.map((rawText, idx) => {
          const doiMatch = rawText.match(/(https:\/\/doi\.org\/[^\s]+)/i);
          return {
            order: idx + 1,
            rawText,
            doiUrl: doiMatch ? doiMatch[1] : null,
          };
        }),
      },
      logs: {
        create: [
          {
            actorId: opts.editorId,
            actorName: "Dr. Tabrani ZA, S.Pd.I., M.S.I., MA.",
            stage: "PUBLISHED",
            action: "Published in issue",
            notes: `Published in Vol. ${opts.volume} No. ${opts.number} (${opts.year}), pp. ${opts.pages}`,
          },
        ],
      },
    },
  });

  const stamped = await stampGalleyMetadata(rawPdf, {
    articleId: article.id,
    volume: opts.volume,
    number: opts.number,
    year: opts.year,
    monthLabel: opts.monthLabel,
    pages: opts.pages,
    doi: opts.doi,
    publishedDate: opts.publishedDate,
    title: opts.title,
    authors: opts.authors.map((a) => a.fullName).join(", "),
    articleUrl: `https://journal.scadindependent.org/index.php/jipeuradeun/article/view/${article.id}`,
    addVisualStamp: true,
  });

  const fileName = `${opts.doi.replace(/[^a-zA-Z0-9._-]/g, "_")}.pdf`;
  const filePath = saveStorageFile("galleys", fileName, stamped.pdfBytes);

  await prisma.articleGalley.create({
    data: {
      articleId: article.id,
      label: "FULL PDF",
      type: "PDF",
      filePath,
      fileName,
      fileSize: stamped.pdfBytes.length,
      pageCount: stamped.pageCount,
      isStamped: true,
      downloads: opts.downloads,
    },
  });

  return article;
}

async function seedAttachedManuscript(opts: {
  issueId: number;
  submitterId: string;
  editorId: string;
}) {
  const doi = "10.26811/jip.v14i3.2211";
  const existing = await prisma.article.findFirst({
    where: { doi },
    include: { galleys: true, references: true },
  });

  const seedPdfPath = path.join(
    process.cwd(),
    "seed-manuscripts",
    "Naskah Sectoral Transmission of Islamic Banking Financing to Real GDP - Insights from Indonesia and Malaysia .pdf"
  );
  if (!fs.existsSync(seedPdfPath)) {
    throw new Error(`Attached seed manuscript PDF not found at ${seedPdfPath}`);
  }

  const rawPdfBuffer = fs.readFileSync(seedPdfPath);
  const inspected = await inspectPdfBuffer(rawPdfBuffer);
  const { abstract, keywords } = extractSeedAbstractAndKeywords(inspected.pagesText[0] || "");
  const references = extractSeedBibliography(inspected.pagesText);

  console.log(
    `[seed] Extracted from manuscript PDF: pages=${inspected.pageCount}, textChars=${inspected.fullText.length}, keywords=${keywords.length}, references=${references.length}`
  );

  const rawManuscriptRel = saveStorageFile(
    "manuscripts",
    "manuscript-sectoral-transmission-islamic-banking.pdf",
    rawPdfBuffer
  );

  let articleId: number;
  if (existing) {
    articleId = existing.id;
    await prisma.citationReference.deleteMany({ where: { articleId } });
    await prisma.articleAuthor.deleteMany({ where: { articleId } });
    await prisma.articleGalley.deleteMany({ where: { articleId } });
    await prisma.article.update({
      where: { id: articleId },
      data: {
        issueId: opts.issueId,
        submitterId: opts.submitterId,
        section: "Articles",
        title: "Sectoral Transmission of Islamic Banking Financing to Real GDP: Insights from Indonesia and Malaysia",
        abstract,
        keywords: JSON.stringify(keywords),
        doi,
        pages: "2211-2244",
        receivedAt: new Date("2025-11-14T00:00:00.000Z"),
        acceptedAt: new Date("2026-04-22T00:00:00.000Z"),
        publishedAt: new Date("2026-09-30T00:00:00.000Z"),
        status: "PUBLISHED",
        submissionStep: 5,
        checklistAccepted: true,
        copyrightAccepted: true,
        manuscriptPath: rawManuscriptRel,
        manuscriptName: "Naskah Sectoral Transmission of Islamic Banking Financing to Real GDP - Insights from Indonesia and Malaysia .pdf",
        fullTextIndex: inspected.fullText,
      },
    });
  } else {
    const created = await prisma.article.create({
      data: {
        issueId: opts.issueId,
        submitterId: opts.submitterId,
        section: "Articles",
        title: "Sectoral Transmission of Islamic Banking Financing to Real GDP: Insights from Indonesia and Malaysia",
        abstract,
        keywords: JSON.stringify(keywords),
        doi,
        pages: "2211-2244",
        receivedAt: new Date("2025-11-14T00:00:00.000Z"),
        acceptedAt: new Date("2026-04-22T00:00:00.000Z"),
        publishedAt: new Date("2026-09-30T00:00:00.000Z"),
        status: "PUBLISHED",
        submissionStep: 5,
        checklistAccepted: true,
        copyrightAccepted: true,
        manuscriptPath: rawManuscriptRel,
        manuscriptName: "Naskah Sectoral Transmission of Islamic Banking Financing to Real GDP - Insights from Indonesia and Malaysia .pdf",
        fullTextIndex: inspected.fullText,
        abstractViews: 418,
        pdfDownloads: 286,
      },
    });
    articleId = created.id;
  }

  await prisma.articleAuthor.createMany({
    data: [
      {
        articleId,
        order: 1,
        fullName: "Arie Febriyansyah",
        email: "febriyansyah_arie@cob.uum.edu.my",
        affiliation: "Universiti Utara Malaysia Kedah, Malaysia",
        country: "Malaysia",
        isCorresponding: true,
        userGroup: "Author",
      },
      {
        articleId,
        order: 2,
        fullName: "Siti Raihan",
        affiliation: "Universitas Islam Negeri Sunan Gunung Djati Bandung, Indonesia",
        country: "Indonesia",
        isCorresponding: false,
        userGroup: "Author",
      },
      {
        articleId,
        order: 3,
        fullName: "M. Rizki Fadillah",
        affiliation: "Universiti Utara Malaysia Kedah, Malaysia",
        country: "Malaysia",
        isCorresponding: false,
        userGroup: "Author",
      },
    ],
  });

  await prisma.citationReference.createMany({
    data: references.map((ref) => ({
      articleId,
      order: ref.order,
      rawText: ref.rawText,
      doiUrl: ref.doiUrl,
    })),
  });

  const stamped = await stampGalleyMetadata(rawPdfBuffer, {
    articleId,
    volume: 14,
    number: 3,
    year: 2026,
    monthLabel: "September",
    pages: "2211-2244",
    doi,
    publishedDate: "2026-09-30",
    title: "Sectoral Transmission of Islamic Banking Financing to Real GDP: Insights from Indonesia and Malaysia",
    authors: "Arie Febriyansyah, Siti Raihan, M. Rizki Fadillah",
    articleUrl: `https://journal.scadindependent.org/index.php/jipeuradeun/article/view/${articleId}`,
    addVisualStamp: true,
  });

  const galleyFileName = "jip-v14i3-2211-sectoral-transmission-islamic-banking.pdf";
  const galleyFilePath = saveStorageFile("galleys", galleyFileName, stamped.pdfBytes);

  await prisma.articleGalley.create({
    data: {
      articleId,
      label: "FULL PDF",
      type: "PDF",
      filePath: galleyFilePath,
      fileName: galleyFileName,
      fileSize: stamped.pdfBytes.length,
      pageCount: stamped.pageCount,
      isStamped: true,
      downloads: 286,
    },
  });

  if (!existing) {
    await prisma.editorialLog.createMany({
      data: [
        {
          articleId,
          actorId: opts.submitterId,
          actorName: "Arie Febriyansyah",
          stage: "SUBMISSION",
          action: "Manuscript submitted",
          notes: "Initial manuscript uploaded via 5-step OJS author submission workflow.",
          createdAt: new Date("2025-11-14T08:00:00.000Z"),
        },
        {
          articleId,
          actorId: opts.editorId,
          actorName: "Dr. Tabrani ZA, S.Pd.I., M.S.I., MA.",
          stage: "PRODUCTION",
          action: "Accepted for publication",
          notes: "Double-blind peer review completed and revisions approved.",
          createdAt: new Date("2026-04-22T10:00:00.000Z"),
        },
        {
          articleId,
          actorId: opts.editorId,
          actorName: "Dr. Tabrani ZA, S.Pd.I., M.S.I., MA.",
          stage: "PUBLISHED",
          action: "Published in Vol. 14 No. 3 (2026)",
          notes: "Galley PDF stamped and published with DOI 10.26811/jip.v14i3.2211 (pp. 2211-2244).",
          createdAt: new Date("2026-09-30T00:00:00.000Z"),
        },
      ],
    });
  }

  return articleId;
}

async function main() {
  console.log("[seed] Initializing Jurnal Ilmiah Peuradeun database seed...");
  const users = await seedUsers();
  const editorId = users["EDITOR_IN_CHIEF"];
  const authorId = users["AUTHOR"];

  await seedConfigAndStats();
  await seedStaticPages();

  const vol14no3 = await upsertIssue({
    volume: 14,
    number: 3,
    year: 2026,
    title: "Vol. 14 No. 3 (2026): Jurnal Ilmiah Peuradeun",
    description:
      "The Indonesian Journal of the Social Sciences — September 2026 Regular Issue featuring multidisciplinary empirical studies in sociology, Islamic finance, education, law, and governance.",
    publishedAt: new Date("2026-09-30T00:00:00.000Z"),
    isCurrent: true,
  });

  const vol14no2 = await upsertIssue({
    volume: 14,
    number: 2,
    year: 2026,
    title: "Vol. 14 No. 2 (2026): Jurnal Ilmiah Peuradeun",
    description: "May 2026 Issue — Social transformation, public policy, and contemporary Asian societies.",
    publishedAt: new Date("2026-05-30T00:00:00.000Z"),
    isCurrent: false,
  });

  const vol14no1 = await upsertIssue({
    volume: 14,
    number: 1,
    year: 2026,
    title: "Vol. 14 No. 1 (2026): Jurnal Ilmiah Peuradeun",
    description: "January 2026 Issue — Culture, law, and community resilience in Southeast Asia.",
    publishedAt: new Date("2026-01-30T00:00:00.000Z"),
    isCurrent: false,
  });

  await upsertIssue({
    volume: 13,
    number: 3,
    year: 2025,
    title: "Vol. 13 No. 3 (2025): Jurnal Ilmiah Peuradeun",
    description: "September 2025 Issue — Multidisciplinary perspectives on social institutions and development.",
    publishedAt: new Date("2025-09-30T00:00:00.000Z"),
    isCurrent: false,
  });

  // Companion articles in Vol. 14 No. 3 (2026)
  await seedCompanionArticle({
    issueId: vol14no3.id,
    volume: 14,
    number: 3,
    year: 2026,
    monthLabel: "September",
    publishedDate: "2026-09-30",
    submitterId: authorId,
    editorId,
    title: "Ulama Dayah and Semantic Transformation: Authorized Localization of Arabic Loanwords in Acehnese Rituals",
    doi: "10.26811/jip.v14i3.2443",
    pages: "1491-1514",
    receivedAt: "2025-09-10",
    acceptedAt: "2026-03-18",
    publishedAt: "2026-09-30",
    abstract:
      "This study examines how Ulama Dayah in Aceh mediate semantic shifts when localizing Arabic religious loanwords within traditional Acehnese ceremonial and liturgical discourse, preserving doctrinal authority alongside indigenous sociolinguistic resonance.",
    keywords: ["Ulama Dayah", "Arabic Loanwords", "Semantic Transformation", "Acehnese Rituals", "Sociolinguistics"],
    authors: [
      { fullName: "Syarifuddin Syarifuddin", affiliation: "UIN Ar-Raniry Banda Aceh, Indonesia", country: "Indonesia", isCorresponding: true },
      { fullName: "Khairul Asyraf Mohd Nathir", affiliation: "Universiti Sains Islam Malaysia, Malaysia", country: "Malaysia" },
      { fullName: "Dolla Sobari", affiliation: "UIN Sunan Kalijaga Yogyakarta, Indonesia", country: "Indonesia" },
      { fullName: "Umi Kulsum", affiliation: "UIN Syarif Hidayatullah Jakarta, Indonesia", country: "Indonesia" },
      { fullName: "Nur Chalis", affiliation: "IAIN Lhokseumawe, Indonesia", country: "Indonesia" },
    ],
    references: [
      "Azra, A. (2004). The Origins of Islamic Reformism in Southeast Asia. Allen & Unwin.",
      "Hadi, A. (2004). Islam and State in Sumatra: A Study of Seventeenth-Century Aceh. Brill. https://doi.org/10.1163/9789047402046",
    ],
    views: 642,
    downloads: 419,
  });

  await seedCompanionArticle({
    issueId: vol14no3.id,
    volume: 14,
    number: 3,
    year: 2026,
    monthLabel: "September",
    publishedDate: "2026-09-30",
    submitterId: authorId,
    editorId,
    title: "Muslim Representation and Inclusive Governance in Southwest Papua’s Special Autonomy Era",
    doi: "10.26811/jip.v14i3.2805",
    pages: "1515-1536",
    receivedAt: "2025-09-22",
    acceptedAt: "2026-04-04",
    publishedAt: "2026-09-30",
    abstract:
      "Employing qualitative institutional analysis, this article evaluates the dynamics of indigenous and Muslim political representation in Southwest Papua under Indonesia’s revised Special Autonomy framework and its implications for participatory local governance.",
    keywords: ["Inclusive Governance", "Special Autonomy", "Southwest Papua", "Representation"],
    authors: [
      { fullName: "Suparto Iribaram", affiliation: "IAIN Fattahul Muluk Papua, Indonesia", country: "Indonesia", isCorresponding: true },
      { fullName: "Muhammad Rusdi Rasyid", affiliation: "IAIN Sorong, Indonesia", country: "Indonesia" },
      { fullName: "Sudirman Sudirman", affiliation: "UIN Maulana Malik Ibrahim Malang, Indonesia", country: "Indonesia" },
      { fullName: "Shushilil Azam bin Shuib", affiliation: "Universiti Malaysia Sabah, Malaysia", country: "Malaysia" },
    ],
    references: [
      "Bertrand, J. (2004). Nationalism and Ethnic Conflict in Indonesia. Cambridge University Press.",
    ],
    views: 511,
    downloads: 304,
  });

  await seedCompanionArticle({
    issueId: vol14no3.id,
    volume: 14,
    number: 3,
    year: 2026,
    monthLabel: "September",
    publishedDate: "2026-09-30",
    submitterId: authorId,
    editorId,
    title: "Bridging Local Wisdom and Digital Transformation: The Role of Ki Hajar Dewantara-Based Leadership in Enhancing Teacher Competency",
    doi: "10.26811/jip.v14i3.1632",
    pages: "1537-1560",
    receivedAt: "2025-10-05",
    acceptedAt: "2026-04-11",
    publishedAt: "2026-09-30",
    abstract:
      "This research investigates how school leadership rooted in Ki Hajar Dewantara’s philosophical triad (Ing Ngarsa Sung Tuladha, Ing Madya Mangun Karsa, Tut Wuri Handayani) accelerates digital pedagogical transformation and teacher readiness across Indonesian secondary schools.",
    keywords: ["Educational Leadership", "Ki Hajar Dewantara", "Digital Transformation", "Teacher Competency"],
    authors: [
      { fullName: "Muhammad Ihsan Dacholfany", affiliation: "Universitas Muhammadiyah Metro, Indonesia", country: "Indonesia", isCorresponding: true },
      { fullName: "Cipto Handoko", affiliation: "Universitas Muhammadiyah Metro, Indonesia", country: "Indonesia" },
      { fullName: "Agus Wibowo", affiliation: "Universitas Negeri Jakarta, Indonesia", country: "Indonesia" },
      { fullName: "Mohd Kasturi Nor Abd Aziz", affiliation: "Universiti Malaysia Perlis, Malaysia", country: "Malaysia" },
    ],
    references: [
      "Fullan, M. (2020). Leading in a Culture of Change (2nd ed.). Jossey-Bass.",
    ],
    views: 498,
    downloads: 356,
  });

  await seedCompanionArticle({
    issueId: vol14no3.id,
    volume: 14,
    number: 3,
    year: 2026,
    monthLabel: "September",
    publishedDate: "2026-09-30",
    submitterId: authorId,
    editorId,
    title: "The Ambivalence of State Policies in Recognizing Local Religions within Indonesia’s Religious Pluralistic Society",
    doi: "10.26811/jip.v14i3.2806",
    pages: "1561-1582",
    receivedAt: "2025-10-18",
    acceptedAt: "2026-04-15",
    publishedAt: "2026-09-30",
    abstract:
      "Focusing on administrative recognition post-Constitutional Court Decision No. 97/PUU-XIV/2016, this paper critiques bureaucratic ambivalences confronting indigenous belief communities (Penghayat Kepercayaan) in accessing civic documentation and equal public services.",
    keywords: ["Local Religions", "Constitutional Rights", "Religious Pluralism", "State Policy", "Indonesia"],
    authors: [
      { fullName: "Hasse Jubba", affiliation: "Universitas Muhammadiyah Yogyakarta, Indonesia", country: "Indonesia", isCorresponding: true },
      { fullName: "Zuly Qodir", affiliation: "Universitas Muhammadiyah Yogyakarta, Indonesia", country: "Indonesia" },
      { fullName: "Salmy Edawati Yaacob", affiliation: "Universiti Kebangsaan Malaysia, Malaysia", country: "Malaysia" },
      { fullName: "Mega Hidayati", affiliation: "Universitas Muhammadiyah Yogyakarta, Indonesia", country: "Indonesia" },
    ],
    references: [
      "Hefner, R. W. (2018). Routledge Handbook of Contemporary Indonesia. Routledge.",
    ],
    views: 534,
    downloads: 342,
  });

  // Past Archive sample articles (Vol. 14 No. 2 & Vol. 14 No. 1)
  await seedCompanionArticle({
    issueId: vol14no2.id,
    volume: 14,
    number: 2,
    year: 2026,
    monthLabel: "May",
    publishedDate: "2026-05-30",
    submitterId: authorId,
    editorId,
    title: "Digital Waqf Governance and Social Welfare Sustainability in Maritime Southeast Asia",
    doi: "10.26811/jip.v14i2.1984",
    pages: "745-768",
    receivedAt: "2025-07-12",
    acceptedAt: "2026-01-25",
    publishedAt: "2026-05-30",
    abstract:
      "This comparative study explores fintech-enabled cash waqf platforms in Indonesia and Malaysia, assessing accountability standards, Shariah governance compliance, and measurable poverty alleviation outcomes.",
    keywords: ["Digital Waqf", "Islamic Social Finance", "Governance", "Southeast Asia"],
    authors: [
      { fullName: "Siti Raihan", affiliation: "UIN Sunan Gunung Djati Bandung, Indonesia", country: "Indonesia", isCorresponding: true },
      { fullName: "Ahmad Fauzi", affiliation: "International Islamic University Malaysia, Malaysia", country: "Malaysia" },
    ],
    references: [
      "Ascarya, A. (2022). The role of Islamic social finance during Covid-19 pandemic in Indonesia's economic recovery. International Journal of Islamic and Middle Eastern Finance and Management, 15(2), 386-405.",
    ],
    views: 812,
    downloads: 520,
  });

  await seedCompanionArticle({
    issueId: vol14no1.id,
    volume: 14,
    number: 1,
    year: 2026,
    monthLabel: "January",
    publishedDate: "2026-01-30",
    submitterId: authorId,
    editorId,
    title: "Adat Courts and Restorative Justice: Institutional Synergy in Rural Aceh Conflict Resolution",
    doi: "10.26811/jip.v14i1.1812",
    pages: "112-136",
    receivedAt: "2025-04-02",
    acceptedAt: "2025-10-14",
    publishedAt: "2026-01-30",
    abstract:
      "Drawing on ethnographic fieldwork across three districts in Aceh, this study demonstrates how Gampong-level Adat councils integrate Islamic legal norms with customary mediation practices to resolve agrarian and domestic disputes.",
    keywords: ["Adat Law", "Restorative Justice", "Aceh", "Legal Pluralism"],
    authors: [
      { fullName: "Teuku Zulfikar", affiliation: "UIN Ar-Raniry Banda Aceh, Indonesia", country: "Indonesia", isCorresponding: true },
      { fullName: "Nurul Huda", affiliation: "Universitas Syiah Kuala, Indonesia", country: "Indonesia" },
    ],
    references: [
      "Bowen, J. R. (2003). Islam, Law, and Equality in Indonesia. Cambridge University Press.",
    ],
    views: 945,
    downloads: 615,
  });

  // Main attached seed manuscript in Vol. 14 No. 3 (2026) — created last so it appears #1 in Latest Publications & pp. 2211-2244 in Current Issue
  const flagshipId = await seedAttachedManuscript({
    issueId: vol14no3.id,
    submitterId: authorId,
    editorId,
  });

  console.log(`[seed] Completed successfully. Flagship manuscript Article ID: ${flagshipId} (DOI: 10.26811/jip.v14i3.2211)`);
}

main()
  .catch((err) => {
    console.error("[seed] FAILED:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
