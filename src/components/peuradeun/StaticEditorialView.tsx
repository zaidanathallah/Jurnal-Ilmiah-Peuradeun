import React from "react";
import Link from "next/link";
import { BASE_PATH } from "@/lib/ojs-constants";
import { sanitizeEditorialHtml } from "@/lib/security";

function cleanContentHtml(raw: string): string {
  // Remove trailing closing pkp_structure_main div if captured from raw HTML
  let html = raw.replace(/<\/div>\s*<!--\s*pkp_structure_main\s*-->\s*$/i, "");
  // Rewrite external Peuradeun site links to relative local OJS routes so visitors never bounce to .org
  html = html.replace(
    /https?:\/\/(?:www\.)?journal\.scadindependent\.org\/index\.php\/jipeuradeun/gi,
    BASE_PATH
  );
  html = html.replace(
    /https?:\/\/(?:www\.)?journal\.scadindependent\.org\/?/gi,
    `${BASE_PATH}/`
  );
  html = html.replace(/https:\/\/mjl\.clarivate\.com:\//gi, "https://mjl.clarivate.com/");
  return sanitizeEditorialHtml(html);
}

export function StaticEditorialView({
  title,
  contentHtml,
}: {
  title: string;
  contentHtml: string;
}) {
  const cleaned = cleanContentHtml(contentHtml);
  const hasBreadcrumb = cleaned.includes("cmp_breadcrumbs");

  return (
    <div className="jip-static-wrapper">
      {!hasBreadcrumb && (
        <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
          <ol>
            <li>
              <Link href={BASE_PATH}>Home</Link>
              <span className="separator">/</span>
            </li>
            <li className="current" aria-current="page">
              <span>{title}</span>
            </li>
          </ol>
        </nav>
      )}
      <div
        className="jip-static-html"
        dangerouslySetInnerHTML={{ __html: cleaned }}
      />
    </div>
  );
}
