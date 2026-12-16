import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BASE_PATH, JOURNAL_META } from "@/lib/ojs-constants";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function parseKeywords(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // fallback
  }
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const verb = sp.get("verb") || "Identify";
  const metadataPrefix = sp.get("metadataPrefix") || "oai_dc";
  const identifier = sp.get("identifier") || "";
  const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const baseUrl = `${origin}${BASE_PATH}/oai`;
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  const wrap = (inner: string) => `<?xml version="1.0" encoding="UTF-8"?>
<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/"
\txmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
\txsi:schemaLocation="http://www.openarchives.org/OAI/2.0/ http://www.openarchives.org/OAI/2.0/OAI-PMH.xsd">
\t<responseDate>${nowIso}</responseDate>
\t<request verb="${escapeXml(verb)}"${metadataPrefix ? ` metadataPrefix="${escapeXml(metadataPrefix)}"` : ""}>${escapeXml(baseUrl)}</request>
${inner}
</OAI-PMH>`;

  const repoDomain = (() => {
    try {
      return `ojs.${new URL(origin).hostname}`;
    } catch {
      return "ojs.journal.scadindependent.com";
    }
  })();

  if (verb === "Identify") {
    return new NextResponse(
      wrap(`\t<Identify>
\t\t<repositoryName>${escapeXml(JOURNAL_META.title)}</repositoryName>
\t\t<baseURL>${escapeXml(baseUrl)}</baseURL>
\t\t<protocolVersion>2.0</protocolVersion>
\t\t<adminEmail>${escapeXml(JOURNAL_META.adminEmail)}</adminEmail>
\t\t<earliestDatestamp>2017-07-29T03:47:11Z</earliestDatestamp>
\t\t<deletedRecord>persistent</deletedRecord>
\t\t<granularity>YYYY-MM-DDThh:mm:ssZ</granularity>
\t\t<description>
\t\t\t<oai-identifier xmlns="http://www.openarchives.org/OAI/2.0/oai-identifier">
\t\t\t\t<scheme>oai</scheme>
\t\t\t\t<repositoryIdentifier>${escapeXml(repoDomain)}</repositoryIdentifier>
\t\t\t\t<delimiter>:</delimiter>
\t\t\t\t<sampleIdentifier>oai:${escapeXml(repoDomain)}:article/1</sampleIdentifier>
\t\t\t</oai-identifier>
\t\t</description>
\t</Identify>`),
      { status: 200, headers: { "Content-Type": "text/xml; charset=utf-8" } }
    );
  }

  if (verb === "ListMetadataFormats") {
    return new NextResponse(
      wrap(`\t<ListMetadataFormats>
\t\t<metadataFormat>
\t\t\t<metadataPrefix>oai_dc</metadataPrefix>
\t\t\t<schema>http://www.openarchives.org/OAI/2.0/oai_dc.xsd</schema>
\t\t\t<metadataNamespace>http://www.openarchives.org/OAI/2.0/oai_dc/</metadataNamespace>
\t\t</metadataFormat>
\t</ListMetadataFormats>`),
      { status: 200, headers: { "Content-Type": "text/xml; charset=utf-8" } }
    );
  }

  if (verb === "ListSets") {
    return new NextResponse(
      wrap(`\t<ListSets>
\t\t<set>
\t\t\t<setSpec>jipeuradeun</setSpec>
\t\t\t<setName>${escapeXml(JOURNAL_META.title)}</setName>
\t\t</set>
\t\t<set>
\t\t\t<setSpec>jipeuradeun:ART</setSpec>
\t\t\t<setName>Articles</setName>
\t\t</set>
\t</ListSets>`),
      { status: 200, headers: { "Content-Type": "text/xml; charset=utf-8" } }
    );
  }

  const articles = await prisma.article.findMany({
    where: { status: "PUBLISHED" },
    include: {
      authors: { orderBy: { order: "asc" } },
      issue: true,
    },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
  });

  if (verb === "ListIdentifiers") {
    const headers = articles
      .map((a) => {
        const dt = new Date(a.updatedAt || a.publishedAt || new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
        return `\t\t<header>
\t\t\t<identifier>oai:${escapeXml(repoDomain)}:article/${a.id}</identifier>
\t\t\t<datestamp>${dt}</datestamp>
\t\t\t<setSpec>jipeuradeun:ART</setSpec>
\t\t</header>`;
      })
      .join("\n");
    return new NextResponse(wrap(`\t<ListIdentifiers>\n${headers}\n\t</ListIdentifiers>`), {
      status: 200,
      headers: { "Content-Type": "text/xml; charset=utf-8" },
    });
  }

  if (verb === "GetRecord") {
    const idMatch = identifier.match(/article\/(\d+)$/);
    const targetId = idMatch ? Number(idMatch[1]) : Number(identifier);
    const article = articles.find((a) => a.id === targetId);
    if (!article) {
      return new NextResponse(
        wrap(`\t<error code="idDoesNotExist">No matching identifier found.</error>`),
        { status: 200, headers: { "Content-Type": "text/xml; charset=utf-8" } }
      );
    }
    return new NextResponse(
      wrap(`\t<GetRecord>\n${renderOaiRecord(article, origin)}\n\t</GetRecord>`),
      { status: 200, headers: { "Content-Type": "text/xml; charset=utf-8" } }
    );
  }

  if (verb === "ListRecords") {
    const recordsXml = articles.map((a) => renderOaiRecord(a, origin)).join("\n");
    return new NextResponse(wrap(`\t<ListRecords>\n${recordsXml}\n\t</ListRecords>`), {
      status: 200,
      headers: { "Content-Type": "text/xml; charset=utf-8" },
    });
  }

  return new NextResponse(
    wrap(`\t<error code="badVerb">Unsupported OAI-PMH verb.</error>`),
    { status: 200, headers: { "Content-Type": "text/xml; charset=utf-8" } }
  );
}

function renderOaiRecord(
  article: {
    id: number;
    title: string;
    abstract: string;
    keywords: string;
    doi: string | null;
    pages: string | null;
    publishedAt: Date | null;
    updatedAt: Date;
    authors: Array<{ fullName: string }>;
    issue: { volume: number; number: number; year: number } | null;
  },
  origin: string
): string {
  const dt = new Date(article.updatedAt || article.publishedAt || new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
  const pubDate = (article.publishedAt ? new Date(article.publishedAt) : new Date()).toISOString().slice(0, 10);
  const articleUrl = `${origin}${BASE_PATH}/article/view/${article.id}`;
  const repoDomain = (() => {
    try {
      return `ojs.${new URL(origin).hostname}`;
    } catch {
      return "ojs.journal.scadindependent.com";
    }
  })();
  const creators = article.authors
    .map((a) => `\t\t\t\t\t<dc:creator>${escapeXml(a.fullName)}</dc:creator>`)
    .join("\n");
  const subjects = parseKeywords(article.keywords)
    .map((k) => `\t\t\t\t\t<dc:subject xml:lang="en-US">${escapeXml(k)}</dc:subject>`)
    .join("\n");
  const sourceIssue = article.issue
    ? `${JOURNAL_META.title}; Vol. ${article.issue.volume} No. ${article.issue.number} (${article.issue.year})${article.pages ? `; ${article.pages}` : ""}`
    : JOURNAL_META.title;

  return `\t\t<record>
\t\t<header>
\t\t\t\t<identifier>oai:${escapeXml(repoDomain)}:article/${article.id}</identifier>
\t\t\t\t<datestamp>${dt}</datestamp>
\t\t\t\t<setSpec>jipeuradeun:ART</setSpec>
\t\t\t</header>
\t\t\t<metadata>
\t\t\t\t<oai_dc:dc
\t\t\t\t\txmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/"
\t\t\t\t\txmlns:dc="http://purl.org/dc/elements/1.1/"
\t\t\t\t\txmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
\t\t\t\t\txsi:schemaLocation="http://www.openarchives.org/OAI/2.0/oai_dc/ http://www.openarchives.org/OAI/2.0/oai_dc.xsd">
\t\t\t\t\t<dc:title xml:lang="en-US">${escapeXml(article.title)}</dc:title>
${creators}
${subjects}
\t\t\t\t\t<dc:description xml:lang="en-US">${escapeXml(article.abstract)}</dc:description>
\t\t\t\t\t<dc:publisher xml:lang="en-US">${escapeXml(JOURNAL_META.publisher)}</dc:publisher>
\t\t\t\t\t<dc:date>${pubDate}</dc:date>
\t\t\t\t\t<dc:type>info:eu-repo/semantics/article</dc:type>
\t\t\t\t\t<dc:type>info:eu-repo/semantics/publishedVersion</dc:type>
\t\t\t\t\t<dc:format>application/pdf</dc:format>
\t\t\t\t\t<dc:identifier>${escapeXml(articleUrl)}</dc:identifier>
${article.doi ? `\t\t\t\t\t<dc:identifier>${escapeXml(article.doi)}</dc:identifier>` : ""}
\t\t\t\t\t<dc:source xml:lang="en-US">${escapeXml(sourceIssue)}</dc:source>
\t\t\t\t\t<dc:source>${escapeXml(JOURNAL_META.issnOnline)}</dc:source>
\t\t\t\t\t<dc:source>${escapeXml(JOURNAL_META.issnPrint)}</dc:source>
\t\t\t\t\t<dc:language>en</dc:language>
\t\t\t\t\t<dc:rights>Copyright (c) ${new Date(pubDate).getFullYear()} ${escapeXml(article.authors.map((a) => a.fullName).join(", "))}</dc:rights>
\t\t\t\t\t<dc:rights>${escapeXml(JOURNAL_META.licenseUrl)}</dc:rights>
\t\t\t\t</oai_dc:dc>
\t\t\t</metadata>
\t\t</record>`;
}
