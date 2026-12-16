"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";
import { ArticleSummaryCard, type ArticleSummaryData } from "./ArticleSummaryCard";

const YEARS = Array.from({ length: 13 }, (_, idx) => String(2014 + idx));
const MONTHS = [
  { value: "1", label: "Jan" },
  { value: "2", label: "Feb" },
  { value: "3", label: "Mar" },
  { value: "4", label: "Apr" },
  { value: "5", label: "May" },
  { value: "6", label: "Jun" },
  { value: "7", label: "Jul" },
  { value: "8", label: "Aug" },
  { value: "9", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
];
const DAYS = Array.from({ length: 31 }, (_, idx) => String(idx + 1));

export function SearchClient({
  initialQ,
  initialAuthor,
  initialFromYear,
  initialFromMonth,
  initialFromDay,
  initialToYear,
  initialToMonth,
  initialToDay,
  hasFilter,
  results,
}: {
  initialQ: string;
  initialAuthor: string;
  initialFromYear: string;
  initialFromMonth: string;
  initialFromDay: string;
  initialToYear: string;
  initialToMonth: string;
  initialToDay: string;
  hasFilter: boolean;
  results: ArticleSummaryData[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQ);
  const [authors, setAuthors] = useState(initialAuthor);
  const [dateFromYear, setDateFromYear] = useState(initialFromYear);
  const [dateFromMonth, setDateFromMonth] = useState(initialFromMonth);
  const [dateFromDay, setDateFromDay] = useState(initialFromDay);
  const [dateToYear, setDateToYear] = useState(initialToYear);
  const [dateToMonth, setDateToMonth] = useState(initialToMonth);
  const [dateToDay, setDateToDay] = useState(initialToDay);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("query", query.trim());
    if (authors.trim()) params.set("authors", authors.trim());
    if (dateFromYear) params.set("dateFromYear", dateFromYear);
    if (dateFromMonth) params.set("dateFromMonth", dateFromMonth);
    if (dateFromDay) params.set("dateFromDay", dateFromDay);
    if (dateToYear) params.set("dateToYear", dateToYear);
    if (dateToMonth) params.set("dateToMonth", dateToMonth);
    if (dateToDay) params.set("dateToDay", dateToDay);
    const qs = params.toString();
    router.push(qs ? `${BASE_PATH}/search?${qs}` : `${BASE_PATH}/search`);
  }

  return (
    <div className="page page_search">
      <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
        <ol>
          <li>
            <Link href={BASE_PATH}>Home</Link>
            <span className="separator">/</span>
          </li>
          <li className="current" aria-current="page">
            <span>Search</span>
          </li>
        </ol>
      </nav>

      <h1>Search</h1>

      <form className="cmp_form" onSubmit={handleSearch} role="form">
        <div className="search_input">
          <label className="pkp_screen_reader" htmlFor="query">
            Search articles for
          </label>
          <input
            type="text"
            id="query"
            name="query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="query"
            placeholder="Search"
          />
        </div>

        <fieldset className="search_advanced">
          <legend>Advanced filters</legend>
          <div className="search_advanced-grid">
            <div className="date_range">
              <div className="from">
                <fieldset>
                  <legend>Published After</legend>
                  <div className="fields-row">
                    <label htmlFor="dateFromYear">Year</label>
                    <select
                      id="dateFromYear"
                      name="dateFromYear"
                      data-part="Year"
                      value={dateFromYear}
                      onChange={(e) => setDateFromYear(e.target.value)}
                    >
                      <option value=""></option>
                      {YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="dateFromMonth">Month</label>
                    <select
                      id="dateFromMonth"
                      name="dateFromMonth"
                      data-part="Month"
                      value={dateFromMonth}
                      onChange={(e) => setDateFromMonth(e.target.value)}
                    >
                      <option value=""></option>
                      {MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="dateFromDay">Day</label>
                    <select
                      id="dateFromDay"
                      name="dateFromDay"
                      data-part="Day"
                      value={dateFromDay}
                      onChange={(e) => setDateFromDay(e.target.value)}
                    >
                      <option value=""></option>
                      {DAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </fieldset>
              </div>

              <div className="to">
                <fieldset>
                  <legend>Published Before</legend>
                  <div className="fields-row">
                    <label htmlFor="dateToYear">Year</label>
                    <select
                      id="dateToYear"
                      name="dateToYear"
                      data-part="Year"
                      value={dateToYear}
                      onChange={(e) => setDateToYear(e.target.value)}
                    >
                      <option value=""></option>
                      {YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="dateToMonth">Month</label>
                    <select
                      id="dateToMonth"
                      name="dateToMonth"
                      data-part="Month"
                      value={dateToMonth}
                      onChange={(e) => setDateToMonth(e.target.value)}
                    >
                      <option value=""></option>
                      {MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="dateToDay">Day</label>
                    <select
                      id="dateToDay"
                      name="dateToDay"
                      data-part="Day"
                      value={dateToDay}
                      onChange={(e) => setDateToDay(e.target.value)}
                    >
                      <option value=""></option>
                      {DAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </fieldset>
              </div>
            </div>

            <div className="author-filter">
              <label htmlFor="authors">
                <span className="label">By Author</span>
              </label>
              <input
                type="text"
                id="authors"
                name="authors"
                value={authors}
                onChange={(e) => setAuthors(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <div className="submit">
          <button className="submit" type="submit">
            <span className="jip-search-addon" aria-hidden="true">
              <Search size={14} strokeWidth={2.2} />
            </span>
            <span>Search</span>
          </button>
        </div>
      </form>

      <h2 className="pkp_screen_reader">Search Results</h2>

      {hasFilter ? (
        results.length > 0 ? (
          <ul className="search_results space-y-2.5 mt-6">
            {results.map((article) => (
              <li key={article.id}>
                <ArticleSummaryCard article={article} />
              </li>
            ))}
          </ul>
        ) : (
          <span role="status">
            <div className="cmp_notification notice">No Results</div>
          </span>
        )
      ) : (
        <span role="status">
          <div className="cmp_notification notice">
            Enter keywords, author name, DOI, or publication date range to search articles.
          </div>
        </span>
      )}
    </div>
  );
}
