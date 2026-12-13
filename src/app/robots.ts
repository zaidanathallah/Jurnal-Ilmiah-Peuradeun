import type { MetadataRoute } from "next";
import { BASE_PATH } from "@/lib/ojs-constants";

export default function robots(): MetadataRoute.Robots {
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const disallowList = [
    "/api/",
    `${BASE_PATH}/submissions`,
    `${BASE_PATH}/manageIssues`,
    `${BASE_PATH}/login`,
    `${BASE_PATH}/user/register`,
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", `${BASE_PATH}/`, "/llms.txt", "/llms-full.txt", "/sitemap.xml"],
        disallow: disallowList,
      },
      {
        userAgent: [
          "Googlebot",
          "Google-Extended",
          "OAI-SearchBot",
          "GPTBot",
          "PerplexityBot",
          "ClaudeBot",
          "Applebot-Extended",
        ],
        allow: ["/", `${BASE_PATH}/`, "/llms.txt", "/llms-full.txt", "/sitemap.xml"],
        disallow: disallowList,
      },
    ],
    sitemap: `${siteBase}/sitemap.xml`,
  };
}
