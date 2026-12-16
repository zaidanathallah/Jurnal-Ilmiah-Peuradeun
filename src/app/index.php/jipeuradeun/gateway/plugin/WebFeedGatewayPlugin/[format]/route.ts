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
    // fallback comma separated
  }
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ format: string }> }
) {
  const { format } = await context.params;
  const fmt = format.toLowerCase();
  const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const journalUrl = `${origin}${BASE_PATH}`;

  const articles = await prisma.article.findMany({
    where: { status: "PUBLISHED" },
    include: {
      authors: { orderBy: { order: "asc" } },
      issue: true,
    },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: 30,
  });

  const latestDate = articles[0]?.publishedAt || new Date();
  const isoUpdated = new Date(latestDate).toISOString();
  const rfc822Date = new Date(latestDate).toUTCString();

  if (fmt === "atom") {
    const entries = articles
      .map((a) => {
        const url = `${journalUrl}/article/view/${a.id}`;
        const updated = new Date(a.updatedAt || a.publishedAt || new Date()).toISOString();
        const authorsXml = a.authors
          .map((au) => `\t\t<author>\n\t\t\t<name>${escapeXml(au.fullName)}</name>\n\t\t</author>`)
          .join("\n");
        const catsXml = parseKeywords(a.keywords)
          .map((k) => `\t\t<category term="${escapeXml(k)}" />`)
          .join("\n");
        return `\t<entry>
\t\t<id>${escapeXml(url)}</id>
\t\t<title>${escapeXml(a.title)}</title>
\t\t<updated>${updated}</updated>
${authorsXml}
\t\t<link rel="alternate" href="${escapeXml(url)}" />
${catsXml}
\t\t<summary type="html">${escapeXml(`<p><em>${a.abstract}</em></p>`)}</summary>
\t</entry>`;
      })
      .join("\n");

    const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
\t<id>${escapeXml(`${journalUrl}/gateway/plugin/WebFeedGatewayPlugin/atom`)}</id>
\t<title>${escapeXml(JOURNAL_META.title)}</title>
\t<updated>${isoUpdated}</updated>
\t<author>
\t\t<name>Editorial JIP</name>
\t\t<email>${escapeXml(JOURNAL_META.adminEmail)}</email>
\t</author>
\t<link rel="alternate" href="${escapeXml(journalUrl)}" />
\t<link rel="self" type="application/atom+xml" href="${escapeXml(`${journalUrl}/gateway/plugin/WebFeedGatewayPlugin/atom`)}" />
\t<generator uri="https://pkp.sfu.ca/ojs/" version="3.4.0.9">Open Journal Systems</generator>
\t<subtitle type="html">${escapeXml(JOURNAL_META.subtitle)} — ${escapeXml(JOURNAL_META.accreditation)}</subtitle>
${entries}
</feed>`;

    return new NextResponse(xml, {
      status: 200,
      headers: { "Content-Type": "application/atom+xml; charset=utf-8" },
    });
  }

  if (fmt === "rss2") {
    const items = articles
      .map((a) => {
        const url = `${journalUrl}/article/view/${a.id}`;
        const pub = new Date(a.publishedAt || new Date()).toUTCString();
        const creatorStr = a.authors.map((au) => au.fullName).join(", ");
        const cats = parseKeywords(a.keywords)
          .map((k) => `\t\t\t<category>${escapeXml(k)}</category>`)
          .join("\n");
        return `\t\t<item>
\t\t\t<title>${escapeXml(a.title)}</title>
\t\t\t<link>${escapeXml(url)}</link>
\t\t\t<guid isPermaLink="true">${escapeXml(url)}</guid>
\t\t\t<description>${escapeXml(`<p><em>${a.abstract}</em></p>`)}</description>
\t\t\t<dc:creator>${escapeXml(creatorStr)}</dc:creator>
${cats}
\t\t\t<pubDate>${pub}</pubDate>
\t\t</item>`;
      })
      .join("\n");

    const xml = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:cc="http://web.resource.org/cc/" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:atom="http://www.w3.org/2005/Atom">
\t<channel>
\t\t<atom:link href="${escapeXml(`${journalUrl}/gateway/plugin/WebFeedGatewayPlugin/rss2`)}" rel="self" type="application/rss+xml" />
\t\t<title>${escapeXml(JOURNAL_META.title)}</title>
\t\t<link>${escapeXml(journalUrl)}</link>
\t\t<description>${escapeXml(JOURNAL_META.subtitle)} (${escapeXml(JOURNAL_META.accreditation)})</description>
\t\t<language>en</language>
\t\t<managingEditor>${escapeXml(JOURNAL_META.adminEmail)} (Editorial JIP)</managingEditor>
\t\t<pubDate>${rfc822Date}</pubDate>
\t\t<generator>Open Journal Systems 3.4.0.9</generator>
\t\t<ttl>60</ttl>
${items}
\t</channel>
</rss>`;

    return new NextResponse(xml, {
      status: 200,
      headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
    });
  }

  // Default: RDF / RSS 1.0 ("rss")
  const seqItems = articles
    .map((a) => `\t\t\t\t<rdf:li rdf:resource="${escapeXml(`${journalUrl}/article/view/${a.id}`)}" />`)
    .join("\n");
  const rdfItems = articles
    .map((a) => {
      const url = `${journalUrl}/article/view/${a.id}`;
      const creatorStr = a.authors.map((au) => au.fullName).join(", ");
      const dateStr = new Date(a.publishedAt || new Date()).toISOString().slice(0, 10);
      return `\t<item rdf:about="${escapeXml(url)}">
\t\t<title>${escapeXml(a.title)}</title>
\t\t<link>${escapeXml(url)}</link>
\t\t<description>${escapeXml(a.abstract)}</description>
\t\t<dc:creator>${escapeXml(creatorStr)}</dc:creator>
\t\t<dc:date>${dateStr}</dc:date>
${a.doi ? `\t\t<prism:doi>${escapeXml(a.doi)}</prism:doi>` : ""}
\t</item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<rdf:RDF
\txmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
\txmlns="http://purl.org/rss/1.0/"
\txmlns:dc="http://purl.org/dc/elements/1.1/"
\txmlns:prism="http://prismstandard.org/namespaces/1.2/basic/"
\txmlns:cc="http://web.resource.org/cc/">
\t<channel rdf:about="${escapeXml(journalUrl)}">
\t\t<title>${escapeXml(JOURNAL_META.title)}</title>
\t\t<link>${escapeXml(journalUrl)}</link>
\t\t<description>${escapeXml(JOURNAL_META.subtitle)}</description>
\t\t<dc:publisher>${escapeXml(JOURNAL_META.publisher)}</dc:publisher>
\t\t<dc:language>en</dc:language>
\t\t<prism:publicationName>${escapeXml(JOURNAL_META.title)}</prism:publicationName>
\t\t<prism:issn>${escapeXml(JOURNAL_META.issnPrint)}</prism:issn>
\t\t<items>
\t\t\t<rdf:Seq>
${seqItems}
\t\t\t</rdf:Seq>
\t\t</items>
\t</channel>
${rdfItems}
</rdf:RDF>`;

  return new NextResponse(xml, {
    status: 200,
    headers: { "Content-Type": "application/rdf+xml; charset=utf-8" },
  });
}
