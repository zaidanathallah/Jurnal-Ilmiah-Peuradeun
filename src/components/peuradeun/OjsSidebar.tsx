import React from "react";
import Link from "next/link";
import {
  Award,
  Send,
  Menu,
  Users,
  Target,
  Scale,
  Unlock,
  Copyright,
  FileBadge2,
  CopyCheck,
  Cpu,
  Archive,
  Database,
  Banknote,
  ListChecks,
  BarChart3,
  BookUser,
  GitBranch,
  ShieldCheck,
  Shuffle,
  Eye,
  ListOrdered,
  GraduationCap,
  BookOpen,
  FileText,
  IdCard,
  FileCheck2,
  Building2,
  Globe,
  Wrench,
  Quote,
  TrendingUp,
  Info,
  Newspaper,
  PenTool,
  Landmark,
  UserPlus,
  MapPin,
  ChevronRight,
} from "lucide-react";
import { BASE_PATH, TOOL_RECOMMENDATIONS } from "@/lib/ojs-constants";

export interface LatestArticleItem {
  id: number;
  title: string;
  publishedAt: Date | null;
  authors: Array<{ fullName: string }>;
}

export interface VisitorStatView {
  totalPageviews: number;
  uniqueVisitors: number;
  todayPageviews: number;
  monthPageviews: number;
  countries: Array<{ code: string; name: string; flag: string; count: number }>;
}

interface OjsSidebarProps {
  latestArticles: LatestArticleItem[];
  visitorStat: VisitorStatView;
}

function SidebarItem({
  href,
  label,
  icon,
  goldIcon = false,
  external = false,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  goldIcon?: boolean;
  external?: boolean;
}) {
  const inner = (
    <>
      <span
        className={`flex-none grid place-items-center w-6 h-6 rounded-[6px] bg-[#0f14b6] ${
          goldIcon ? "text-[#c9a227]" : "text-white"
        } transition-colors group-hover:bg-[#c9a227] group-hover:text-[#221864]`}
      >
        {icon}
      </span>
      <span className="flex-1 text-[12px] font-semibold leading-[1.25]">{label}</span>
      <ChevronRight size={13} className="opacity-50 transition-transform group-hover:opacity-100 group-hover:translate-x-0.5" />
    </>
  );

  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="group">
        {inner}
      </a>
    );
  }
  return (
    <Link href={href} className="group">
      {inner}
    </Link>
  );
}

export function OjsSidebar({ latestArticles, visitorStat }: OjsSidebarProps) {
  return (
    <aside className="pkp_structure_sidebar left" role="complementary">
      <h2 className="title pkp_screen_reader">menusidebar</h2>
      <div className="jip-side">
        {/* 1. Journal Rank */}
        <div className="sb">
          <p className="sbh">
            <Award size={13} className="text-[#f1d27a]" />
            <span>Journal Rank</span>
          </p>
          <div className="pics">
            <a
              className="ph tall sjr p-2.5"
              title="SCImago Journal & Country Rank"
              href="https://www.scimagojr.com/journalsearch.php?q=21101176849&tip=sid&exact=no"
              target="_blank"
              rel="noopener noreferrer"
            >
              <img
                src="/images/peuradeun/scimago-sjr.png"
                alt="SCImago Journal & Country Rank — Q1 Arts and Humanities (SJR 2025: 0.42)"
                className="w-full max-w-[200px] h-auto mx-auto"
              />
            </a>
          </div>
        </div>

        {/* 2. Submit Paper CTA */}
        <Link className="cta" href={`${BASE_PATH}/about/submissions`}>
          <span className="grid place-items-center w-6 h-6 rounded-[6px] bg-white/15">
            <Send size={13} />
          </span>
          <span>Submit Paper</span>
        </Link>

        {/* 3. Main Menu (14 links) */}
        <div className="sb">
          <p className="sbh">
            <Menu size={13} className="text-[#f1d27a]" />
            <span>Main Menu</span>
          </p>
          <div className="sbm">
            <SidebarItem href={`${BASE_PATH}/about/editorialTeam`} label="Editorial Team" icon={<Users size={12} />} />
            <SidebarItem href={`${BASE_PATH}/scope`} label="Aims, Focus & Scope" icon={<Target size={12} />} />
            <SidebarItem href={`${BASE_PATH}/ethics`} label="Publication Ethics" icon={<Scale size={12} />} />
            <SidebarItem href={`${BASE_PATH}/about/EditorialPolicies#OpenAccessPolicy`} label="Open Access Policy" icon={<Unlock size={12} />} />
            <SidebarItem href={`${BASE_PATH}/about/EditorialPolicies#CopyrightNotice`} label="Copyright Notice" icon={<Copyright size={12} />} />
            <SidebarItem href={`${BASE_PATH}/about/EditorialPolicies#License`} label="License" icon={<FileBadge2 size={12} />} />
            <SidebarItem href={`${BASE_PATH}/plagiarism`} label="Policy for Plagiarism" icon={<CopyCheck size={12} />} />
            <SidebarItem href={`${BASE_PATH}/GenAIPolicies`} label="Generative AI Policies" icon={<Cpu size={12} />} />
            <SidebarItem href={`${BASE_PATH}/archiving`} label="Archiving Policy" icon={<Archive size={12} />} />
            <SidebarItem href={`${BASE_PATH}/repository`} label="Repository Policy" icon={<Database size={12} />} />
            <SidebarItem href={`${BASE_PATH}/charge`} label="Participation Charge" icon={<Banknote size={12} />} />
            <SidebarItem href={`${BASE_PATH}/indexed`} label="Abstracting & Indexing" icon={<ListChecks size={12} />} />
            <SidebarItem href={`${BASE_PATH}/statistics`} label="Journal Statistics" icon={<BarChart3 size={12} />} />
            <SidebarItem href={`${BASE_PATH}/search/authors`} label="Author Index" icon={<BookUser size={12} />} />
          </div>
        </div>

        {/* 4. Workflow (4 links) */}
        <div className="sb">
          <p className="sbh">
            <GitBranch size={13} className="text-[#f1d27a]" />
            <span>Workflow</span>
          </p>
          <div className="sbm">
            <SidebarItem href={`${BASE_PATH}/integrity`} label="Editorial Integrity" icon={<ShieldCheck size={12} />} />
            <SidebarItem href={`${BASE_PATH}/workflow`} label="Editorial Workflow" icon={<Shuffle size={12} />} />
            <SidebarItem href={`${BASE_PATH}/reviewprocess`} label="Peer Review Process" icon={<Eye size={12} />} />
            <SidebarItem href={`${BASE_PATH}/publicationprocedure`} label="Publication Procedure" icon={<ListOrdered size={12} />} />
          </div>
        </div>

        {/* 5. Guide for Author (4 links with gold symbols) */}
        <div className="sb">
          <p className="sbh">
            <GraduationCap size={13} className="text-[#f1d27a]" />
            <span>Guide for Author</span>
          </p>
          <div className="sbm">
            <SidebarItem href={`${BASE_PATH}/authorguidelines`} label="Author Guidelines" icon={<BookOpen size={12} />} goldIcon />
            <SidebarItem href={`${BASE_PATH}/authorguidelines#dl-template`} label="Journal Template" icon={<FileText size={12} />} goldIcon />
            <SidebarItem href={`${BASE_PATH}/authorguidelines#dl-titlepage`} label="Title Page" icon={<IdCard size={12} />} goldIcon />
            <SidebarItem href={`${BASE_PATH}/authorguidelines#dl-statement`} label="Author Statement Form" icon={<FileCheck2 size={12} />} goldIcon />
          </div>
        </div>

        {/* 6. Publisher */}
        <div className="sb">
          <p className="sbh">
            <Building2 size={13} className="text-[#f1d27a]" />
            <span>Publisher</span>
          </p>
          <div className="pics">
            <a className="ph tall" href="https://www.scadindependent.org" target="_blank" rel="noopener noreferrer">
              <img src="/images/peuradeun/scad-independent.jpg" alt="SCAD Independent" className="max-w-full h-auto mx-auto" />
            </a>
          </div>
        </div>

        {/* 7. Indexed */}
        <div className="sb">
          <p className="sbh">
            <Globe size={13} className="text-[#f1d27a]" />
            <span>Indexed</span>
          </p>
          <div className="pics">
            <a className="ph" href="https://www.scopus.com/sourceid/21101176849" target="_blank" rel="noopener noreferrer">
              <img src="/images/peuradeun/idx-scopus.png" alt="Scopus" className="max-h-[44px] w-auto mx-auto" />
            </a>
            <a
              className="ph"
              href="https://mjl.clarivate.com/search-results?issn=2338-8617"
              target="_blank"
              rel="noopener noreferrer"
            >
              <img src="/images/peuradeun/idx-wos.jpg" alt="Web of Science" className="max-h-[44px] w-auto mx-auto" />
            </a>
            <a className="ph" href="https://sinta.kemdiktisaintek.go.id/journals/profile/1038" target="_blank" rel="noopener noreferrer">
              <img src="/images/peuradeun/idx-sinta.png" alt="Sinta 1" className="max-h-[44px] w-auto mx-auto" />
            </a>
            <a
              className="ph"
              href="https://journals.indexcopernicus.com/search/journal/issue?issueId=all&journalId=31386"
              target="_blank"
              rel="noopener noreferrer"
            >
              <img src="/images/peuradeun/idx-copernicus.png" alt="Index Copernicus International" className="max-h-[44px] w-auto mx-auto" />
            </a>
          </div>
          <Link className="other" href={`${BASE_PATH}/indexed`}>
            Other &rarr;
          </Link>
        </div>

        {/* 8. Tool Recommendations */}
        <div className="sb">
          <p className="sbh">
            <Wrench size={13} className="text-[#f1d27a]" />
            <span>Tool Recommendations</span>
          </p>
          <div className="pics two">
            {TOOL_RECOMMENDATIONS.map((tool) => (
              <a key={tool.name} className="ph" href={tool.url} target="_blank" rel="noopener noreferrer" title={tool.name}>
                <img src={tool.image} alt={tool.name} className="max-h-[38px] w-auto mx-auto" />
              </a>
            ))}
          </div>
        </div>

        {/* 9. Citation Analysis */}
        <div className="sb">
          <p className="sbh">
            <Quote size={13} className="text-[#f1d27a]" />
            <span>Citation Analysis</span>
          </p>
          <div className="sbm">
            <SidebarItem
              href={`${BASE_PATH}/citationanalysis#ScopusCitationAnalysis`}
              label="Scopus Citation Analysis"
              icon={<TrendingUp size={12} />}
            />
            <SidebarItem
              href={`${BASE_PATH}/citationanalysis#GoogleScholar`}
              label="Google Scholar Citation Analysis"
              icon={<GraduationCap size={12} />}
            />
          </div>
        </div>

        {/* 10. Information */}
        <div className="sb">
          <p className="sbh">
            <Info size={13} className="text-[#f1d27a]" />
            <span>Information</span>
          </p>
          <div className="sbm">
            <SidebarItem href={`${BASE_PATH}/information/readers`} label="For Readers" icon={<Newspaper size={12} />} />
            <SidebarItem href={`${BASE_PATH}/information/authors`} label="For Authors" icon={<PenTool size={12} />} />
            <SidebarItem href={`${BASE_PATH}/information/librarians`} label="For Librarians" icon={<Landmark size={12} />} />
          </div>
        </div>

        {/* 11. Become a Reviewer CTA */}
        <Link className="cta" href={`${BASE_PATH}/becomeareviewer`}>
          <span className="grid place-items-center w-6 h-6 rounded-[6px] bg-white/15">
            <UserPlus size={13} />
          </span>
          <span>Become a Reviewer</span>
        </Link>

        {/* 12. Visitor Counter & Flag Counter */}
        <div className="sb">
          <p className="sbh">
            <MapPin size={13} className="text-[#f1d27a]" />
            <span>Visitor</span>
          </p>
          <div className="rounded-[10px] border border-[#e4e2ec] bg-white p-2.5 space-y-2 text-[11px] font-display">
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded-md bg-[#eceefc] px-2 py-1.5">
                <div className="text-[9.5px] uppercase tracking-wider text-[#5d5f73] font-bold">Pageviews</div>
                <div className="text-[13px] font-bold text-[#0f14b6] tabular-nums">
                  {visitorStat.totalPageviews.toLocaleString("en-US")}
                </div>
              </div>
              <div className="rounded-md bg-[#f7efd2] px-2 py-1.5">
                <div className="text-[9.5px] uppercase tracking-wider text-[#8a6a0e] font-bold">Unique</div>
                <div className="text-[13px] font-bold text-[#1d1d2b] tabular-nums">
                  {visitorStat.uniqueVisitors.toLocaleString("en-US")}
                </div>
              </div>
              <div className="rounded-md bg-[#f7f7fd] px-2 py-1 border border-[#e4e2ec]">
                <span className="text-[#5d5f73]">Today: </span>
                <strong className="text-[#1d1d2b] tabular-nums">{visitorStat.todayPageviews.toLocaleString("en-US")}</strong>
              </div>
              <div className="rounded-md bg-[#f7f7fd] px-2 py-1 border border-[#e4e2ec]">
                <span className="text-[#5d5f73]">Month: </span>
                <strong className="text-[#1d1d2b] tabular-nums">{visitorStat.monthPageviews.toLocaleString("en-US")}</strong>
              </div>
            </div>

            <div className="border-t border-[#e4e2ec] pt-2">
              <div className="text-[9.5px] uppercase tracking-wider text-[#5d5f73] font-bold mb-1.5">
                Visitors by Country
              </div>
              <div className="grid grid-cols-3 gap-1">
                {visitorStat.countries.slice(0, 12).map((c) => (
                  <div
                    key={c.code}
                    className="flex items-center justify-between rounded bg-[#f7f7fd] px-1.5 py-0.5 text-[10px]"
                    title={c.name}
                  >
                    <span>
                      {c.flag} {c.code}
                    </span>
                    <span className="font-bold text-[#0f14b6] tabular-nums">
                      {c.count >= 1000 ? `${Math.round(c.count / 1000)}k` : c.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <Link className="other" href={`${BASE_PATH}/statistics`}>
            View Stats &rarr;
          </Link>
        </div>

        {/* Instagram link */}
        <a
          className="ig block text-center"
          href="https://www.instagram.com/scadindependent"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="SCAD Independent on Instagram"
        >
          <img
            src="/images/peuradeun/instagram.png"
            alt="SCAD Independent Instagram"
            width={100}
            height={100}
            className="mx-auto rounded-xl"
          />
        </a>

        {/* 13. Latest publications + Feeds */}
        <div className="pkp_block block_web_feed pt-1">
          <p className="sbh mb-2">
            <BookOpen size={13} className="text-[#f1d27a]" />
            <span>Latest publications</span>
          </p>
          <div className="rounded-[10px] border border-[#e4e2ec] bg-white p-2.5 space-y-2">
            {latestArticles.length > 0 && (
              <ul className="space-y-2 m-0 p-0 list-none">
                {latestArticles.map((art) => (
                  <li key={art.id} className="border-b border-dashed border-[#e4e2ec] pb-1.5 last:border-b-0 last:pb-0">
                    <Link
                      href={`${BASE_PATH}/article/view/${art.id}`}
                      className="block text-[11.5px] font-semibold leading-snug text-[#0f14b6] hover:text-[#0a0e86] hover:underline"
                    >
                      {art.title}
                    </Link>
                    <div className="text-[10.5px] text-[#5d5f73] mt-0.5 truncate">
                      {art.authors.map((a) => a.fullName).join(", ")}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="pt-1.5 border-t border-[#e4e2ec] flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d5f73]">Feeds:</span>
              <a
                href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/atom`}
                title="Atom 1.0 Feed"
                className="hover:opacity-80"
              >
                <img src="/images/peuradeun/atom.svg" alt="Atom logo" className="h-5 w-auto" />
              </a>
              <a
                href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/rss2`}
                title="RSS 2.0 Feed"
                className="hover:opacity-80"
              >
                <img src="/images/peuradeun/rss2.svg" alt="RSS2 logo" className="h-5 w-auto" />
              </a>
              <a
                href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/rss`}
                title="RSS 1.0 Feed"
                className="hover:opacity-80"
              >
                <img src="/images/peuradeun/rss1.svg" alt="RSS1 logo" className="h-5 w-auto" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
