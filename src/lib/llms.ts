import { prisma } from "@/lib/prisma";
import { parseKeywords } from "@/lib/queries";
import { BASE_PATH, JOURNAL_META } from "@/lib/ojs-constants";

export async function buildLlmsSummaryText(origin: string): Promise<string> {
  const base = origin.replace(/\/+$/, "");
  const [config, issues, articles] = await Promise.all([
    prisma.journalConfig.findUnique({ where: { id: 1 } }),
    prisma.issue.findMany({
      where: { isPublished: true },
      orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
    }),
    prisma.article.findMany({
      where: { status: "PUBLISHED" },
      include: {
        issue: { select: { id: true, volume: true, number: true, year: true } },
        authors: { orderBy: { order: "asc" }, select: { fullName: true } },
        galleys: { where: { type: "PDF" }, select: { id: true } },
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: 60,
    }),
  ]);

  const title = config?.title || JOURNAL_META.title;
  const subtitle = config?.subtitle || JOURNAL_META.subtitle;
  const lines: string[] = [
    `# ${title}`,
    "",
    `> ${subtitle} — Peer-reviewed open-access multidisciplinary social sciences journal published triannually (January, May, September) by ${JOURNAL_META.publisher}, Indonesia.`,
    "",
    "## Journal Identity & Indexing",
    `- **URL**: ${base}${BASE_PATH}`,
    `- **ISSN**: ${JOURNAL_META.issnPrint} (Print) · ${JOURNAL_META.issnOnline} (Online)`,
    `- **DOI Prefix**: ${JOURNAL_META.doiPrefix} (Crossref)`,
    `- **Accreditation**: ${JOURNAL_META.accreditation}`,
    `- **Indexed in**: Scopus (Q1 SJR 2025: 0.42), Web of Science (ESCI), Sinta 1, Index Copernicus International, ERIH PLUS, Crossref, Google Scholar, DOAJ/Dimensions/ROAD/Garuda`,
    `- **Editor-in-Chief**: ${JOURNAL_META.editorInChief}`,
    `- **Managing Editor**: ${JOURNAL_META.managingEditor}`,
    `- **Focus & Scope**: Multidisciplinary social sciences emphasizing Asian and global issues across education, Islamic studies, law, economics, Islamic finance, politics, and socio-culture.`,
    `- **License**: ${JOURNAL_META.licenseName} (${JOURNAL_META.licenseUrl})`,
    `- **Full Catalog**: ${base}/llms-full.txt`,
    `- **OAI-PMH 2.0**: ${base}${BASE_PATH}/oai?verb=Identify`,
    `- **Sitemap**: ${base}/sitemap.xml`,
    "",
    `## Published Issues (${issues.length})`,
  ];

  for (const iss of issues) {
    const pubStr = iss.publishedAt ? new Date(iss.publishedAt).toISOString().slice(0, 10) : String(iss.year);
    lines.push(
      `- [${iss.title}](${base}${BASE_PATH}/issue/view/${iss.id}) (Published: ${pubStr})${iss.isCurrent ? " — **Current Issue**" : ""}`
    );
  }

  lines.push("", `## Recent Published Articles (${articles.length} of catalog)`);
  for (const art of articles) {
    const authorsStr = art.authors.map((a) => a.fullName).join(", ");
    const pdfGalley = art.galleys[0];
    const pdfLink = pdfGalley
      ? ` · [Full PDF](${base}${BASE_PATH}/article/download/${art.id}/${pdfGalley.id})`
      : "";
    lines.push(
      `- [${art.title}](${base}${BASE_PATH}/article/view/${art.id}) — ${authorsStr}${art.doi ? ` (DOI: https://doi.org/${art.doi})` : ""}${pdfLink}`
    );
  }

  return lines.join("\n");
}

export async function buildLlmsFullText(origin: string): Promise<string> {
  const base = origin.replace(/\/+$/, "");
  const articles = await prisma.article.findMany({
    where: { status: "PUBLISHED" },
    include: {
      issue: { select: { id: true, volume: true, number: true, year: true, title: true } },
      authors: { orderBy: { order: "asc" } },
      galleys: { where: { type: "PDF" }, select: { id: true } },
    },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
  });

  const lines: string[] = [
    `# ${JOURNAL_META.title} — Complete Published Catalog`,
    "",
    `Source: ${base}${BASE_PATH}`,
    `Total Published Articles: ${articles.length}`,
    `License: ${JOURNAL_META.licenseName} (${JOURNAL_META.licenseUrl})`,
    "",
  ];

  for (const art of articles) {
    const keywords = parseKeywords(art.keywords);
    const pdfGalley = art.galleys[0];
    const authorsLine = art.authors
      .map(
        (a) =>
          `${a.fullName}${a.affiliation ? ` (${a.affiliation})` : ""}${a.orcid ? ` [ORCID: ${a.orcid}]` : ""}`
      )
      .join("; ");

    lines.push(`## ${art.title}`);
    lines.push(`- **Article ID**: ${art.id}`);
    if (art.issue) {
      lines.push(`- **Issue**: ${art.issue.title}`);
    }
    if (art.pages) lines.push(`- **Pages**: ${art.pages}`);
    if (art.doi) lines.push(`- **DOI**: https://doi.org/${art.doi}`);
    lines.push(`- **Authors**: ${authorsLine || "N/A"}`);
    if (keywords.length > 0) lines.push(`- **Keywords**: ${keywords.join(", ")}`);
    lines.push(`- **Abstract URL**: ${base}${BASE_PATH}/article/view/${art.id}`);
    if (pdfGalley) {
      lines.push(`- **Full PDF URL**: ${base}${BASE_PATH}/article/download/${art.id}/${pdfGalley.id}`);
    }
    lines.push("", "### Abstract", art.abstract, "");
  }

  return lines.join("\n");
}
