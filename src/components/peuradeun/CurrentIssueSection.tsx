import React from "react";
import Link from "next/link";
import { Calendar } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";
import { ArticleSummaryCard, type ArticleSummaryData } from "./ArticleSummaryCard";

export interface IssueViewData {
  id: number;
  volume: number;
  number: number;
  year: number;
  title: string;
  description?: string | null;
  coverImage: string;
  publishedAt: Date | null;
  articles: ArticleSummaryData[];
}

export function CurrentIssueSection({
  issue,
  showSectionLabel = true,
  showCover = false,
  showViewAll = true,
}: {
  issue: IssueViewData | null;
  showSectionLabel?: boolean;
  showCover?: boolean;
  showViewAll?: boolean;
}) {
  if (!issue) {
    return (
      <section className="current_issue">
        <a id="homepageIssue" />
        {showSectionLabel && <h2>Current Issue</h2>}
        <div className="rounded-xl border border-[#e4e2ec] bg-white p-6 text-center text-[#5d5f73]">
          No published issue available yet.
        </div>
      </section>
    );
  }

  const pubStr = issue.publishedAt
    ? new Date(issue.publishedAt).toISOString().slice(0, 10)
    : `${issue.year}-09-30`;

  return (
    <section className="current_issue">
      <a id="homepageIssue" />
      {showSectionLabel && <h2>Current Issue</h2>}

      <div className="current_issue_title">{issue.title}</div>

      <div className="obj_issue_toc">
        <div className="heading">
          {showCover && (
            <div className="flex flex-col sm:flex-row gap-4 items-start pt-2 pb-2">
              <img
                src={issue.coverImage || "/uploads/synced/theme/journal-cover.webp"}
                alt={issue.title}
                className="w-[120px] rounded-lg border-2 border-[#c9a227] shadow-md flex-none"
              />
              {issue.description && (
                <p className="text-[13.5px] text-[#3c3e52] leading-relaxed m-0">
                  {issue.description}
                </p>
              )}
            </div>
          )}
          <div className="published">
            <Calendar size={13} className="text-[#c9a227]" />
            <span className="label">Published:</span>
            <span className="value">{pubStr}</span>
          </div>
        </div>

        <div className="sections">
          {issue.articles.length === 0 ? (
            <div className="section">
              <h3>Articles</h3>
              <p className="text-sm text-[#5d5f73] py-4">No articles published in this issue yet.</p>
            </div>
          ) : (
            (() => {
              const groups = new Map<string, ArticleSummaryData[]>();
              for (const art of issue.articles) {
                const secTitle = (art.section || "Articles").trim() || "Articles";
                if (!groups.has(secTitle)) groups.set(secTitle, []);
                groups.get(secTitle)!.push(art);
              }
              return Array.from(groups.entries()).map(([secTitle, secArticles]) => (
                <div key={secTitle} className="section">
                  <h3>{secTitle}</h3>
                  <ul className="cmp_article_list articles">
                    {secArticles.map((article) => (
                      <li key={article.id}>
                        <ArticleSummaryCard article={article} />
                      </li>
                    ))}
                  </ul>
                </div>
              ));
            })()
          )}
        </div>
      </div>

      {showViewAll && (
        <Link href={`${BASE_PATH}/issue/archive`} className="read_more_btn">
          <span>View All Issues</span>
          <span aria-hidden="true">&rarr;</span>
        </Link>
      )}
    </section>
  );
}
