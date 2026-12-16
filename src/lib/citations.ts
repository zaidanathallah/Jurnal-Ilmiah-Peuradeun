export interface CitableArticle {
  id: number;
  title: string;
  subtitle?: string | null;
  doi?: string | null;
  pages?: string | null;
  abstract?: string | null;
  keywords?: string | null;
  publishedAt?: Date | string | null;
  volume?: number;
  number?: number;
  year?: number;
  authors: Array<{
    fullName: string;
    affiliation?: string | null;
  }>;
}

export type CitationFormat = "APA" | "IEEE" | "Chicago" | "Harvard" | "MLA" | "Vancouver";

function splitName(fullName: string): { first: string; last: string; initials: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: "", last: "Unknown", initials: "" };
  if (parts.length === 1) return { first: "", last: parts[0], initials: "" };
  const last = parts[parts.length - 1];
  const rest = parts.slice(0, -1);
  const first = rest.join(" ");
  const initials = rest.map((p) => `${p.charAt(0).toUpperCase()}.`).join(" ");
  return { first, last, initials };
}

function getDoiUrl(doi?: string | null): string {
  if (!doi) return "";
  return doi.startsWith("http") ? doi : `https://doi.org/${doi}`;
}

function getFullTitle(a: CitableArticle): string {
  return a.subtitle ? `${a.title}: ${a.subtitle}` : a.title;
}

export function formatCitation(article: CitableArticle, format: CitationFormat): string {
  const year =
    article.year ??
    (article.publishedAt ? new Date(article.publishedAt).getFullYear() : 2026);
  const vol = article.volume ?? 14;
  const num = article.number ?? 3;
  const pages = article.pages || "1-20";
  const title = getFullTitle(article);
  const doiUrl = getDoiUrl(article.doi);
  const journal = "Jurnal Ilmiah Peuradeun";

  const names = article.authors.map((a) => splitName(a.fullName));

  switch (format) {
    case "APA": {
      const formatted = names.map((n) => (n.initials ? `${n.last}, ${n.initials}` : n.last));
      const authorStr =
        formatted.length > 1
          ? `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`
          : formatted[0] || "Author";
      return `${authorStr} (${year}). ${title}. ${journal}, ${vol}(${num}), ${pages}.${doiUrl ? ` ${doiUrl}` : ""}`;
    }
    case "IEEE": {
      const formatted = names.map((n) => (n.initials ? `${n.initials} ${n.last}` : n.last));
      const authorStr =
        formatted.length > 1
          ? `${formatted.slice(0, -1).join(", ")}, and ${formatted[formatted.length - 1]}`
          : formatted[0] || "Author";
      return `${authorStr}, "${title}," ${journal}, vol. ${vol}, no. ${num}, pp. ${pages}, ${year}.${doiUrl ? ` doi: ${article.doi}.` : ""}`;
    }
    case "Chicago": {
      const formatted = names.map((n, idx) =>
        idx === 0
          ? n.first
            ? `${n.last}, ${n.first}`
            : n.last
          : n.first
            ? `${n.first} ${n.last}`
            : n.last
      );
      const authorStr =
        formatted.length > 1
          ? `${formatted.slice(0, -1).join(", ")}, and ${formatted[formatted.length - 1]}`
          : formatted[0] || "Author";
      return `${authorStr}. "${title}." ${journal} ${vol}, no. ${num} (${year}): ${pages}.${doiUrl ? ` ${doiUrl}.` : ""}`;
    }
    case "Harvard": {
      const formatted = names.map((n) =>
        n.initials ? `${n.last}, ${n.initials.replace(/\s+/g, "")}` : n.last
      );
      const authorStr =
        formatted.length > 1
          ? `${formatted.slice(0, -1).join(", ")} and ${formatted[formatted.length - 1]}`
          : formatted[0] || "Author";
      return `${authorStr} (${year}) '${title}', ${journal}, ${vol}(${num}), pp. ${pages}.${doiUrl ? ` Available at: ${doiUrl}.` : ""}`;
    }
    case "MLA": {
      const firstAuthor = names[0]
        ? names[0].first
          ? `${names[0].last}, ${names[0].first}`
          : names[0].last
        : "Author";
      const authorStr =
        names.length === 1
          ? firstAuthor
          : names.length === 2
            ? `${firstAuthor}, and ${names[1].first ? `${names[1].first} ${names[1].last}` : names[1].last}`
            : `${firstAuthor}, et al.`;
      return `${authorStr}. "${title}." ${journal}, vol. ${vol}, no. ${num}, ${year}, pp. ${pages}.${doiUrl ? ` ${doiUrl}.` : ""}`;
    }
    case "Vancouver": {
      const formatted = names.map((n) =>
        n.initials ? `${n.last} ${n.initials.replace(/[\.\s]/g, "")}` : n.last
      );
      const authorStr = formatted.join(", ") || "Author";
      return `${authorStr}. ${title}. ${journal}. ${year};${vol}(${num}):${pages}.${doiUrl ? ` doi:${article.doi}` : ""}`;
    }
  }
}

function resolveCitationBaseUrl(explicit?: string): string {
  if (explicit) return explicit.replace(/\/+$/, "");
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://journal.scadindependent.com"
  ).replace(/\/+$/, "");
}

export function generateBibtex(article: CitableArticle, baseUrl?: string): string {
  const origin = resolveCitationBaseUrl(baseUrl);
  const year =
    article.year ??
    (article.publishedAt ? new Date(article.publishedAt).getFullYear() : 2026);
  const firstLast = splitName(article.authors[0]?.fullName || "Author").last
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const citeKey = `${firstLast}${year}_${article.id}`;
  const authorField = article.authors
    .map((a) => {
      const n = splitName(a.fullName);
      return n.first ? `${n.last}, ${n.first}` : n.last;
    })
    .join(" and ");

  const lines = [
    `@article{${citeKey},`,
    `  author  = {${authorField}},`,
    `  title   = {${getFullTitle(article)}},`,
    `  journal = {Jurnal Ilmiah Peuradeun},`,
    `  year    = {${year}},`,
    `  volume  = {${article.volume ?? 14}},`,
    `  number  = {${article.number ?? 3}},`,
    `  pages   = {${article.pages || "1-20"}},`,
    `  issn    = {2443-2067},`,
    article.doi ? `  doi     = {${article.doi}},` : null,
    `  url     = {${origin}/index.php/jipeuradeun/article/view/${article.id}}`,
    `}`,
  ].filter(Boolean);

  return lines.join("\n");
}

export function generateRis(article: CitableArticle, baseUrl?: string): string {
  const origin = resolveCitationBaseUrl(baseUrl);
  const year =
    article.year ??
    (article.publishedAt ? new Date(article.publishedAt).getFullYear() : 2026);
  const pages = (article.pages || "").split("-");
  const sp = pages[0]?.trim() || "";
  const ep = pages[1]?.trim() || "";
  let keywordsList: string[] = [];
  if (article.keywords) {
    try {
      const parsed = JSON.parse(article.keywords);
      if (Array.isArray(parsed)) keywordsList = parsed.map(String);
    } catch {
      keywordsList = article.keywords.split(/[,;]/).map((k) => k.trim()).filter(Boolean);
    }
  }

  const lines: string[] = [
    "TY  - JOUR",
    `TI  - ${getFullTitle(article)}`,
    ...article.authors.map((a) => {
      const n = splitName(a.fullName);
      return `AU  - ${n.first ? `${n.last}, ${n.first}` : n.last}`;
    }),
    "JO  - Jurnal Ilmiah Peuradeun",
    "T2  - Jurnal Ilmiah Peuradeun",
    "SN  - 2443-2067",
    `PY  - ${year}`,
    `VL  - ${article.volume ?? 14}`,
    `IS  - ${article.number ?? 3}`,
    ...(sp ? [`SP  - ${sp}`] : []),
    ...(ep ? [`EP  - ${ep}`] : []),
    ...(article.doi ? [`DO  - ${article.doi}`] : []),
    ...keywordsList.map((k) => `KW  - ${k}`),
    ...(article.abstract ? [`AB  - ${article.abstract.replace(/\s+/g, " ").trim()}`] : []),
    `UR  - ${baseUrl}/index.php/jipeuradeun/article/view/${article.id}`,
    "PB  - SCAD Independent",
    "LA  - en",
    "ER  - ",
  ];

  return lines.join("\r\n");
}
