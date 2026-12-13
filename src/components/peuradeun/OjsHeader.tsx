"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Menu, Search, User, LayoutDashboard, LogOut, X } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";
import type { SessionPayload } from "@/lib/auth";

const ABOUT_DROPDOWN = [
  { label: "About the Journal", href: `${BASE_PATH}/about` },
  { label: "Journal Profile", href: `${BASE_PATH}/profile` },
  { label: "Editorial Team", href: `${BASE_PATH}/about/editorialTeam` },
  { label: "Reviewer", href: `${BASE_PATH}/reviewer` },
  { label: "Submissions", href: `${BASE_PATH}/about/submissions` },
  { label: "Privacy Statement", href: `${BASE_PATH}/about/privacy` },
  { label: "Contact", href: `${BASE_PATH}/about/contact` },
];

interface OjsHeaderProps {
  session: SessionPayload | null;
}

export function OjsHeader({ session }: OjsHeaderProps) {
  const pathname = usePathname() || BASE_PATH;
  const router = useRouter();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHome = pathname === BASE_PATH || pathname === `${BASE_PATH}/index`;
  const isAbout =
    pathname.startsWith(`${BASE_PATH}/about`) ||
    pathname === `${BASE_PATH}/profile` ||
    pathname === `${BASE_PATH}/reviewer`;
  const isCurrent = pathname === `${BASE_PATH}/issue/current`;
  const isArchive = pathname.startsWith(`${BASE_PATH}/issue/archive`) || pathname.startsWith(`${BASE_PATH}/issue/view`);
  const isScope = pathname === `${BASE_PATH}/scope`;
  const isPolicies = pathname === `${BASE_PATH}/policies`;
  const isEthics = pathname === `${BASE_PATH}/ethics`;

  async function handleLogout() {
    await fetch("/api/auth/session", { method: "POST" });
    router.refresh();
    window.location.href = BASE_PATH;
  }

  return (
    <header className="pkp_structure_head" id="headerNavigationContainer" role="banner">
      <nav className="cmp_skip_to_content" aria-label="Jump to content links">
        <a href="#pkp_content_main">Skip to main content</a>
        <a href="#siteNav">Skip to main navigation menu</a>
        <a href="#homepageIssue">Skip to the current issue</a>
        <a href="#pkp_content_footer">Skip to site footer</a>
      </nav>

      <div className="pkp_head_wrapper">
        <div className="pkp_site_name_wrapper">
          <button
            type="button"
            className="pkp_site_nav_toggle md:hidden absolute top-2 left-2 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07053d]/70 text-white font-display text-xs font-bold backdrop-blur"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label="Open Menu"
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
            <span>Open Menu</span>
          </button>

          <h1 className="pkp_screen_reader">Jurnal Ilmiah Peuradeun</h1>

          <div className="pkp_site_name relative">
            <Link href={BASE_PATH} className="is_img block">
              <picture>
                <source media="(max-width: 767px)" srcSet="/images/peuradeun/header-mobile.jpg" />
                <img
                  src="/images/peuradeun/header-banner.jpg"
                  width={2400}
                  height={360}
                  alt="Header Jurnal Ilmiah Peuradeun — The Indonesian Journal of the Social Sciences"
                  className="block w-full h-auto"
                />
              </picture>
            </Link>

            {/* Clickable INDEXED IN overlay badges (Scopus, Clarivate WoS, Sinta) */}
            <a
              href="https://www.scopus.com/sourceid/21101176849"
              target="_blank"
              rel="noopener noreferrer"
              title="Indexed in Scopus (Source ID: 21101176849)"
              aria-label="Indexed in Scopus"
              className="hidden md:block absolute z-20 rounded-[5px] border border-transparent transition-all duration-150 hover:scale-[1.04] hover:border-[#f5c518] hover:bg-white/10 hover:shadow-[0_0_14px_rgba(245,197,24,0.75)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
              style={{ left: "78.42%", top: "51.39%", width: "6.21%", height: "16.39%" }}
            />
            <a
              href="https://mjl.clarivate.com/search-results?issn=2338-8617&hide_exact_match_fl=true&utm_source=mjl&utm_medium=share-by-link&utm_campaign=search-results-share-these-results"
              target="_blank"
              rel="noopener noreferrer"
              title="Indexed in Clarivate Analytics — Web of Science (ESCI)"
              aria-label="Indexed in Clarivate Analytics Web of Science"
              className="hidden md:block absolute z-20 rounded-[5px] border border-transparent transition-all duration-150 hover:scale-[1.04] hover:border-[#f5c518] hover:bg-white/10 hover:shadow-[0_0_14px_rgba(245,197,24,0.75)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
              style={{ left: "85.08%", top: "51.39%", width: "6.21%", height: "16.39%" }}
            />
            <a
              href="https://sinta.kemdiktisaintek.go.id/journals/profile/1038"
              target="_blank"
              rel="noopener noreferrer"
              title="Accredited Sinta 1 — Kemdiktisaintek"
              aria-label="Indexed in Sinta 1"
              className="hidden md:block absolute z-20 rounded-[5px] border border-transparent transition-all duration-150 hover:scale-[1.04] hover:border-[#f5c518] hover:bg-white/10 hover:shadow-[0_0_14px_rgba(245,197,24,0.75)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
              style={{ left: "91.75%", top: "51.39%", width: "6.21%", height: "16.39%" }}
            />
          </div>
        </div>

        <div className="pkp_navigation_user_wrapper" id="navigationUserWrapper">
          <ul id="navigationUser" className="pkp_navigation_user pkp_nav_list">
            {session ? (
              <>
                <li className="profile">
                  <Link href={`${BASE_PATH}/submissions`} title={`Signed in as ${session.fullName} (${session.role})`}>
                    <LayoutDashboard size={13} className="text-[#f5d76e]" />
                    <span>Dashboard</span>
                  </Link>
                </li>
                {["ADMIN", "JOURNAL_MANAGER", "EDITOR_IN_CHIEF", "MANAGING_EDITOR"].includes(session.role) && (
                  <li className="profile hidden sm:block">
                    <Link href={`${BASE_PATH}/manageIssues`}>
                      <span>Issues</span>
                    </Link>
                  </li>
                )}
                <li className="profile">
                  <button type="button" onClick={handleLogout} title={`Logout (${session.fullName})`}>
                    <User size={13} className="text-[#f5d76e]" />
                    <span className="hidden sm:inline">{session.fullName.split(" ")[0]}</span>
                    <LogOut size={13} />
                  </button>
                </li>
              </>
            ) : (
              <>
                <li className="profile">
                  <Link href={`${BASE_PATH}/user/register`}>Register</Link>
                </li>
                <li className="profile">
                  <Link href={`${BASE_PATH}/login`}>Login</Link>
                </li>
              </>
            )}
          </ul>
        </div>

        <nav className="pkp_site_nav_menu" aria-label="Site Navigation">
          <a id="siteNav" />
          <div className="pkp_navigation_primary_row hidden md:block">
            <div className="pkp_navigation_primary_wrapper">
              <ul id="navigationPrimary" className="pkp_navigation_primary pkp_nav_list">
                <li>
                  <Link href={BASE_PATH} className={isHome ? "is-active" : ""}>
                    HOME
                  </Link>
                </li>
                <li
                  onMouseEnter={() => setAboutOpen(true)}
                  onMouseLeave={() => setAboutOpen(false)}
                >
                  <button
                    type="button"
                    className={isAbout ? "is-active" : ""}
                    aria-haspopup="true"
                    aria-expanded={aboutOpen}
                    onClick={() => setAboutOpen((v) => !v)}
                  >
                    <span>About</span>
                    <ChevronDown size={13} />
                  </button>
                  {aboutOpen && (
                    <ul className="dropdown-menu">
                      {ABOUT_DROPDOWN.map((item) => (
                        <li key={item.href}>
                          <Link href={item.href} onClick={() => setAboutOpen(false)}>
                            {item.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
                <li>
                  <Link href={`${BASE_PATH}/issue/current`} className={isCurrent ? "is-active" : ""}>
                    Current
                  </Link>
                </li>
                <li>
                  <Link href={`${BASE_PATH}/issue/archive`} className={isArchive ? "is-active" : ""}>
                    Archives
                  </Link>
                </li>
                <li>
                  <Link href={`${BASE_PATH}/scope`} className={isScope ? "is-active" : ""}>
                    Focus and Scope
                  </Link>
                </li>
                <li>
                  <Link href={`${BASE_PATH}/policies`} className={isPolicies ? "is-active" : ""}>
                    Editorial Policies
                  </Link>
                </li>
                <li>
                  <Link href={`${BASE_PATH}/ethics`} className={isEthics ? "is-active" : ""}>
                    Publication Ethics
                  </Link>
                </li>
              </ul>

              <div className="pkp_navigation_search_wrapper">
                <Link href={`${BASE_PATH}/search`} className="pkp_search pkp_search_desktop">
                  <Search size={14} className="text-[#f5d76e]" />
                  <span>Search</span>
                </Link>
              </div>
            </div>
          </div>

          {mobileOpen && (
            <div className="md:hidden bg-[#fbefc4] border-t-[3px] border-[#c9a227] px-4 py-3 space-y-1 font-display text-xs font-bold uppercase text-[#0a0e86]">
              <Link href={BASE_PATH} onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-[#0f14b6] hover:text-white">
                HOME
              </Link>
              <div className="py-1 px-3 text-[11px] text-[#8a6a0e]">About</div>
              <div className="pl-4 space-y-1">
                {ABOUT_DROPDOWN.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="block py-1.5 px-3 rounded-lg text-[11.5px] normal-case font-semibold text-[#0f14b6] hover:bg-[#eceefc]"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              <Link href={`${BASE_PATH}/issue/current`} onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-[#0f14b6] hover:text-white">
                Current
              </Link>
              <Link href={`${BASE_PATH}/issue/archive`} onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-[#0f14b6] hover:text-white">
                Archives
              </Link>
              <Link href={`${BASE_PATH}/scope`} onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-[#0f14b6] hover:text-white">
                Focus and Scope
              </Link>
              <Link href={`${BASE_PATH}/policies`} onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-[#0f14b6] hover:text-white">
                Editorial Policies
              </Link>
              <Link href={`${BASE_PATH}/ethics`} onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-[#0f14b6] hover:text-white">
                Publication Ethics
              </Link>
              <Link href={`${BASE_PATH}/search`} onClick={() => setMobileOpen(false)} className="flex items-center gap-2 py-2 px-3 rounded-lg bg-[#0f14b6] text-white">
                <Search size={14} className="text-[#f5d76e]" />
                <span>Search</span>
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
