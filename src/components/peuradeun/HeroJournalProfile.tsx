"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Book,
  Barcode,
  Link2,
  GraduationCap,
  User,
  Building2,
  Flag,
  Calendar,
  Globe,
  ZoomIn,
  X,
} from "lucide-react";
import { BASE_PATH, INDEXED_BY_LIST } from "@/lib/ojs-constants";

function RowIcon({ icon }: { icon: React.ReactNode }) {
  return (
    <span className="absolute left-[9px] top-1/2 -translate-y-1/2 w-[18px] h-[18px] rounded-full bg-[#0f14b6] text-white grid place-items-center transition-all group-hover:bg-[#c9a227] group-hover:text-[#221864] group-hover:scale-110">
      {icon}
    </span>
  );
}

export function HeroJournalProfile() {
  const [zoomOpen, setZoomOpen] = useState(false);

  return (
    <div className="jip-home gf">
      <div id="jip-glance" className="glance">
        <div className="cover relative group">
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="block w-full h-full cursor-zoom-in border-0 p-0 bg-transparent relative"
            title="View cover"
          >
            <img
              src="/images/peuradeun/journal-cover.jpg"
              alt="Jurnal Ilmiah Peuradeun cover"
            />
            <span className="absolute right-1.5 bottom-1.5 w-[26px] h-[26px] rounded-full bg-[#c9a227] text-[#221864] grid place-items-center shadow-[0_0_0_2px_#fff] opacity-0 scale-75 transition-all group-hover:opacity-100 group-hover:scale-100">
              <ZoomIn size={13} />
            </span>
          </button>
        </div>

        <div className="tiles">
          <div className="f group">
            <RowIcon icon={<Book size={10} />} />
            <p className="k">Journal Title</p>
            <p className="v">Jurnal Ilmiah Peuradeun</p>
          </div>
          <div className="f group">
            <RowIcon icon={<Barcode size={10} />} />
            <p className="k">ISSN</p>
            <p className="v">
              <a href="https://issn.perpusnas.go.id/terbit/detail/1377661617" target="_blank" rel="noopener noreferrer">
                2338-8617
              </a>{" "}
              (print) ·{" "}
              <a href="https://issn.perpusnas.go.id/terbit/detail/1429414056" target="_blank" rel="noopener noreferrer">
                2443-2067
              </a>{" "}
              (online)
            </p>
          </div>
          <div className="f group">
            <RowIcon icon={<Link2 size={10} />} />
            <p className="k">DOI Prefix</p>
            <p className="v">
              <a href="https://search.crossref.org/?q=+2443-2067&from_ui=yes" target="_blank" rel="noopener noreferrer">
                10.26811
              </a>{" "}
              by Crossref
            </p>
          </div>
          <div className="f group">
            <RowIcon icon={<GraduationCap size={10} />} />
            <p className="k">Editor in Chief</p>
            <p className="v">
              <a href="https://scholar.google.co.id/citations?user=cwUcbUQAAAAJ&hl=id&oi=ao" target="_blank" rel="noopener noreferrer">
                Dr. Tabrani ZA, S.Pd.I., M.S.I., MA.
              </a>
            </p>
          </div>
          <div className="f group">
            <RowIcon icon={<User size={10} />} />
            <p className="k">Managing Editor</p>
            <p className="v">
              <a href="https://scholar.google.co.id/citations?hl=id&user=Sa6X1ZcAAAAJ" target="_blank" rel="noopener noreferrer">
                Ramzi Murziqin, S.HI., MA.
              </a>
            </p>
          </div>
          <div className="f group">
            <RowIcon icon={<Building2 size={10} />} />
            <p className="k">Publisher</p>
            <p className="v">
              <a href="https://www.scadindependent.org/" target="_blank" rel="noopener noreferrer">
                SCAD Independent
              </a>
            </p>
          </div>
          <div className="f group">
            <RowIcon icon={<Flag size={10} />} />
            <p className="k">Country</p>
            <p className="v">Indonesia</p>
          </div>
          <div className="f group">
            <RowIcon icon={<Calendar size={10} />} />
            <p className="k">Frequency</p>
            <p className="v">3 issues per year (January, May, and September)</p>
          </div>
          <div className="f group">
            <RowIcon icon={<Globe size={10} />} />
            <p className="k">Indexed</p>
            <p className="v ixs">
              <a href="https://www.scopus.com/sourceid/21101176849" target="_blank" rel="noopener noreferrer">
                Scopus
              </a>
              <a
                href="https://mjl.clarivate.com/search-results?issn=2338-8617&hide_exact_match_fl=true&utm_source=mjl&utm_medium=share-by-link&utm_campaign=search-results-share-these-results"
                target="_blank"
                rel="noopener noreferrer"
              >
                Web of Science
              </a>
              <a href="https://sinta.kemdiktisaintek.go.id/journals/profile/1038" target="_blank" rel="noopener noreferrer">
                Sinta
              </a>
              <a href="https://scholar.google.co.id/citations?user=dPKTQQwAAAAJ&hl=id" target="_blank" rel="noopener noreferrer">
                Google Scholar
              </a>
            </p>
          </div>
        </div>
      </div>

      <p className="about">
        <strong>Jurnal Ilmiah Peuradeun (JIP),</strong> <em>the Indonesian Journal of the Social Sciences,</em> is a
        leading peer-reviewed and open-access journal, that publishes scholarly works and specializes in the social
        sciences that emphasize contemporary Asian issues with interdisciplinary and multidisciplinary approaches. This
        journal publishes scholarly articles that address key development issues in Asia across the domains of education,
        politics, law, economics, and socio-culture, with a particular emphasis on interdisciplinary and multidisciplinary
        approaches. JIP has been <Link href={`${BASE_PATH}/accredited`}>accredited</Link> Rank 1 (
        <a href="https://sinta.kemdiktisaintek.go.id/journals/profile/1038" target="_blank" rel="noopener noreferrer">
          Sinta 1
        </a>
        ) by the Ministry of Education, Culture, Research, and Technology, the Republic of Indonesia, through the Decree
        of the Director-General of Higher Education, Research, and Technology No. 72/E/KPT/2024, dated April 1, 2024.
        This accreditation is valid until the May 2027 edition. JIP is currently indexed by Scopus, Web of Science, Sinta,
        MAS, Index Copernicus International, Moraref, Crossref, Google Scholar, OAJI, BASE, ROAD, Garuda, ROOT Indexing,
        and <Link href={`${BASE_PATH}/indexed`}>others</Link>. JIP offers open access to its content and is licensed
        under a Creative Commons Attribution-ShareAlike 4.0 International License (
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">
          CC-BY-SA
        </a>
        ) as the optimal license for the publication, distribution, use, and reuse of scholarly works.
      </p>

      <div className="ixhead">
        <h3>
          <span className="grid place-items-center w-[30px] h-[30px] rounded-[9px] bg-[#c9a227] text-[#221864]">
            <Globe size={15} />
          </span>
          <span>Indexed by</span>
        </h3>
        <Link className="more" href={`${BASE_PATH}/indexed`}>
          View all &rarr;
        </Link>
      </div>

      <div className="logos">
        {INDEXED_BY_LIST.map((idx) => (
          <a
            key={idx.name}
            className="lg"
            title={idx.name}
            href={idx.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <img src={idx.image} alt={idx.name} loading="lazy" />
          </a>
        ))}
      </div>

      {zoomOpen && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-6 bg-[#0a0823]/90">
          <div className="relative flex flex-col items-center gap-3 max-w-[92vw]">
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Close"
              className="fixed top-4 right-4 w-11 h-11 rounded-full bg-white/15 text-white grid place-items-center hover:bg-[#c9a227] hover:text-[#221864]"
            >
              <X size={22} />
            </button>
            <img
              src="/images/peuradeun/journal-cover.jpg"
              alt="Jurnal Ilmiah Peuradeun cover"
              className="max-h-[80vh] w-auto rounded-2xl border-4 border-[#c9a227] bg-white shadow-2xl"
            />
            <span className="font-display text-sm font-semibold text-white">Jurnal Ilmiah Peuradeun</span>
          </div>
        </div>
      )}
    </div>
  );
}
