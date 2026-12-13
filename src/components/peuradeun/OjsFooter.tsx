"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight, ArrowUp } from "lucide-react";
import { BASE_PATH } from "@/lib/ojs-constants";

export function OjsFooter() {
  return (
    <>
      <div className="pkp_structure_footer_wrapper" role="contentinfo">
        <a id="pkp_content_footer" />
        <div className="pkp_structure_footer">
          <div className="pkp_footer_content">
            <div className="jip-foot">
              <div className="fcol fbrand flex flex-col">
                <p className="font-display font-bold text-[17px] leading-[1.25] text-white m-0">
                  Jurnal Ilmiah Peuradeun
                </p>
                <p className="mt-0.5 font-serif italic text-[13.5px] leading-[1.35] text-[#f1d27a] m-0">
                  The Indonesian Journal of the Social Sciences
                </p>
                <p className="mt-1 text-[13px] text-[#c9cef7] m-0">
                  Published by{" "}
                  <a
                    href="https://www.scadindependent.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-white font-bold no-underline hover:text-[#f1d27a] hover:underline"
                  >
                    SCAD Independent
                  </a>
                </p>

                <p className="mt-4 mb-1.5 font-display font-bold text-[13px] text-[#f1d27a]">
                  Content Use Policy
                </p>
                <p className="text-[13px] text-[#dfe2ff] flex flex-wrap items-center gap-2.5 m-0">
                  <a
                    href="https://creativecommons.org/licenses/by-sa/4.0/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img
                      src="/images/peuradeun/cc-by-sa.png"
                      alt="Creative Commons License"
                      width={88}
                      height={31}
                      className="block"
                    />
                  </a>
                  <span>
                    JIP is licensed under{" "}
                    <a
                      href="https://creativecommons.org/licenses/by-sa/4.0/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#f1d27a] no-underline hover:underline"
                    >
                      CC BY-SA 4.0
                    </a>
                  </span>
                </p>

                <p className="mt-auto pt-4 text-[12px] leading-[1.45] text-[#aab1ee]">
                  Website © SCAD Independent · Articles © the authors · CC BY-SA 4.0
                </p>
              </div>

              <div className="fcol">
                <p className="mb-2 font-display font-bold text-[11px] tracking-[0.16em] uppercase text-[#f1d27a]">
                  Information
                </p>
                <ul className="list-none m-0 p-0 grid gap-1">
                  {[
                    { label: "About the Journal", href: `${BASE_PATH}/about` },
                    { label: "Editorial Team", href: `${BASE_PATH}/about/editorialTeam` },
                    { label: "Author Guidelines", href: `${BASE_PATH}/authorguidelines` },
                    { label: "Contact", href: `${BASE_PATH}/about/contact` },
                  ].map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="inline-flex items-center gap-1.5 text-white font-display font-semibold text-[13px] no-underline transition-all hover:text-[#f1d27a] hover:translate-x-1 hover:underline"
                      >
                        <ChevronRight size={13} className="text-[#c9a227]" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="fcol">
                <p className="mb-2 font-display font-bold text-[11px] tracking-[0.16em] uppercase text-[#f1d27a]">
                  Policies
                </p>
                <ul className="list-none m-0 p-0 grid gap-1">
                  {[
                    { label: "Focus and Scope", href: `${BASE_PATH}/scope` },
                    { label: "Editorial Policies", href: `${BASE_PATH}/policies` },
                    { label: "Publication Ethics", href: `${BASE_PATH}/ethics` },
                    { label: "Editorial Workflow", href: `${BASE_PATH}/workflow` },
                  ].map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="inline-flex items-center gap-1.5 text-white font-display font-semibold text-[13px] no-underline transition-all hover:text-[#f1d27a] hover:translate-x-1 hover:underline"
                      >
                        <ChevronRight size={13} className="text-[#c9a227]" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="md:absolute md:right-[30px] md:bottom-[14px] mt-4 md:mt-0 text-left md:text-right">
            <Link href={`${BASE_PATH}/about/aboutThisPublishingSystem`} title="About this Publishing System">
              <img
                alt="More information about the publishing system, Platform and Workflow by OJS/PKP."
                src="/images/peuradeun/ojs-brand.png"
                className="inline-block h-[50px] w-auto brightness-0 invert opacity-95 hover:opacity-80 transition-opacity"
              />
            </Link>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="Back to top"
        className="fixed right-[18px] bottom-[18px] z-50 w-[46px] h-[46px] rounded-full bg-[#221864] text-white grid place-items-center shadow-[0_8px_20px_rgba(21,15,69,0.25)] transition-colors hover:bg-[#c9a227] hover:text-[#221864]"
      >
        <ArrowUp size={20} strokeWidth={2.5} />
      </button>
    </>
  );
}
