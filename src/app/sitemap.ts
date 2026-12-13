import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { BASE_PATH } from "@/lib/ojs-constants";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

  const [issues, articles, staticPages] = await Promise.all([
    prisma.issue.findMany({
      where: { isPublished: true },
      select: { id: true, updatedAt: true, publishedAt: true, isCurrent: true },
      orderBy: [{ year: "desc" }, { volume: "desc" }, { number: "desc" }],
    }),
    prisma.article.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        updatedAt: true,
        publishedAt: true,
        galleys: { where: { type: "PDF" }, select: { id: true } },
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    }),
    prisma.staticPage.findMany({
      select: { slug: true, updatedAt: true },
    }),
  ]);

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${siteBase}${BASE_PATH}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteBase}${BASE_PATH}/issue/current`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteBase}${BASE_PATH}/issue/archive`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${siteBase}${BASE_PATH}/search`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${siteBase}/llms.txt`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.6,
    },
  ];

  for (const sp of staticPages) {
    entries.push({
      url: `${siteBase}${BASE_PATH}/${sp.slug}`,
      lastModified: sp.updatedAt,
      changeFrequency: "monthly",
      priority: 0.65,
    });
  }

  for (const iss of issues) {
    entries.push({
      url: `${siteBase}${BASE_PATH}/issue/view/${iss.id}`,
      lastModified: iss.updatedAt || iss.publishedAt || new Date(),
      changeFrequency: iss.isCurrent ? "weekly" : "yearly",
      priority: iss.isCurrent ? 0.9 : 0.75,
    });
  }

  for (const art of articles) {
    const lm = art.updatedAt || art.publishedAt || new Date();
    entries.push({
      url: `${siteBase}${BASE_PATH}/article/view/${art.id}`,
      lastModified: lm,
      changeFrequency: "monthly",
      priority: 0.85,
    });
    for (const gal of art.galleys) {
      entries.push({
        url: `${siteBase}${BASE_PATH}/article/view/${art.id}/${gal.id}`,
        lastModified: lm,
        changeFrequency: "yearly",
        priority: 0.7,
      });
    }
  }

  return entries;
}
