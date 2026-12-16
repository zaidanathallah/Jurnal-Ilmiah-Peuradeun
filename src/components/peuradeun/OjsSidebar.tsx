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
import { BASE_PATH, EXTERNAL_LINKS, FLAG_COUNTER_ROWS, TOOL_RECOMMENDATIONS } from "@/lib/ojs-constants";
import { FlagIconSvg } from "./FlagIconSvg";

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
  latestArticles?: LatestArticleItem[];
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

export function OjsSidebar({ visitorStat }: OjsSidebarProps) {
  const paddedCounter = String(visitorStat.totalPageviews).padStart(8, "0");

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
              href={EXTERNAL_LINKS.scimago}
              target="_blank"
              rel="noopener noreferrer"
            >
              <img
                src="/uploads/synced/theme/scimago-sjr.webp"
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
            <a className="ph tall" href={EXTERNAL_LINKS.scad} target="_blank" rel="noopener noreferrer">
              <img src="/uploads/synced/theme/scad-independent.webp" alt="SCAD Independent" className="max-w-full h-auto mx-auto" />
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
            <a className="ph" href={EXTERNAL_LINKS.scopus} target="_blank" rel="noopener noreferrer">
              <img src="/uploads/synced/theme/idx-scopus.webp" alt="Scopus" className="max-h-[44px] w-auto mx-auto" />
            </a>
            <a
              className="ph"
              href={EXTERNAL_LINKS.wos}
              target="_blank"
              rel="noopener noreferrer"
            >
              <img src="/uploads/synced/theme/idx-wos.webp" alt="Web of Science" className="max-h-[44px] w-auto mx-auto" />
            </a>
            <a className="ph" href={EXTERNAL_LINKS.sinta} target="_blank" rel="noopener noreferrer">
              <img src="/uploads/synced/theme/idx-sinta.webp" alt="Sinta 1" className="max-h-[44px] w-auto mx-auto" />
            </a>
            <a
              className="ph"
              href={EXTERNAL_LINKS.copernicus}
              target="_blank"
              rel="noopener noreferrer"
            >
              <img src="/uploads/synced/theme/idx-copernicus.webp" alt="Index Copernicus International" className="max-h-[44px] w-auto mx-auto" />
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
              href={`${BASE_PATH}/citationanalysis#scopus`}
              label="Scopus Citation Analysis"
              icon={<TrendingUp size={12} />}
            />
            <SidebarItem
              href={`${BASE_PATH}/citationanalysis#other`}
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

        {/* 12. Visitor Counter (Statcounter Odometer) & Flag Counter */}
        <div className="sb">
          <p className="sbh">
            <MapPin size={13} className="text-[#f1d27a]" />
            <span>Visitor</span>
          </p>
          <div className="pics">
            <a
              className="ph sc"
              title="Statcounter — Jurnal Ilmiah Peuradeun"
              href={EXTERNAL_LINKS.statcounter}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span
                className="inline-block bg-[#0b0b0b] text-white font-mono text-[11px] font-bold tracking-[0.09em] px-2 py-[2px] border border-[#9b9b9b] shadow-[inset_0_0_0_1px_#000,0_1px_2px_rgba(0,0,0,0.2)] tabular-nums"
                aria-label={`Visitor counter ${paddedCounter}`}
              >
                {paddedCounter}
              </span>
            </a>

            <a
              className="ph tall !p-1.5 no-underline"
              title="Flag Counter — Jurnal Ilmiah Peuradeun"
              href={EXTERNAL_LINKS.flagCounter}
              target="_blank"
              rel="noopener noreferrer"
            >
              <div className="w-full border border-[#cccccc] rounded-[3px] bg-white overflow-hidden font-sans text-black">
                <div className="flex items-center justify-between px-2 pt-1.5 pb-1">
                  <span className="text-[13px] font-bold leading-none text-black">Visitors</span>
                  <span className="text-[9px] font-normal text-[#333333] leading-none">
                    See more&#9654;
                  </span>
                </div>
                <div className="px-2 pb-1.5 space-y-[3px]">
                  {FLAG_COUNTER_ROWS.map((row, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-3 gap-x-1.5 items-center">
                      {row.map((country) => (
                        <div
                          key={country.code}
                          className="flex items-center gap-1 min-w-0"
                          title={country.name}
                        >
                          <FlagIconSvg code={country.code} title={country.name} />
                          <span className="text-[10px] font-normal leading-tight text-black tabular-nums truncate">
                            {country.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="bg-[#bcbcbc] px-1.5 py-[2px] flex items-center justify-end gap-1 text-white">
                  <span className="inline-flex items-center justify-center rounded-[2px] border border-white/70 bg-[#9b9b9b] px-1 text-[8px] font-bold leading-tight">
                    FC
                  </span>
                  <span className="text-[9.5px] font-bold tracking-wider uppercase leading-none">
                    FLAG
                  </span>
                  <span className="text-[9.5px] font-normal bg-[#7f7f7f] px-1 rounded-[1px] leading-tight">
                    counter
                  </span>
                </div>
              </div>
            </a>
          </div>
          <a
            className="other"
            href={EXTERNAL_LINKS.statcounter}
            target="_blank"
            rel="noopener noreferrer"
          >
            View Stats &rarr;
          </a>
        </div>

        {/* Instagram link */}
        <a
          className="ig block text-center"
          href={EXTERNAL_LINKS.instagram}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Follow SCAD Independent on Instagram"
        >
          <img
            src="/uploads/synced/theme/instagram.webp"
            alt="Follow us on Instagram (@scadindependent)"
            width={807}
            height={258}
            className="mx-auto block w-full max-w-[205px] h-auto"
          />
        </a>

        {/* 13. Latest publications (Standard OJS WebFeed block: heading + 3 XML feed badges) */}
        <div className="pkp_block block_web_feed pt-1">
          <h2 className="title">Latest publications</h2>
          <div className="content">
            <ul>
              <li>
                <a
                  href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/atom`}
                  title="Atom 1.0 Feed"
                >
                  <img src="/uploads/synced/theme/atom.svg" alt="Atom logo" className="h-[18px] w-auto" />
                </a>
              </li>
              <li>
                <a
                  href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/rss2`}
                  title="RSS 2.0 Feed"
                >
                  <img src="/uploads/synced/theme/rss2.svg" alt="RSS2 logo" className="h-[18px] w-auto" />
                </a>
              </li>
              <li>
                <a
                  href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/rss`}
                  title="RSS 1.0 Feed"
                >
                  <img src="/uploads/synced/theme/rss1.svg" alt="RSS1 logo" className="h-[18px] w-auto" />
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </aside>
  );
}
