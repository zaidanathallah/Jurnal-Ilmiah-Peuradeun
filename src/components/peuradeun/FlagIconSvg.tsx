import React from "react";

/** Crisp deterministic 16x11 mini SVG country flags for the Flag Counter widget. */
export function FlagIconSvg({ code, title }: { code: string; title: string }) {
  const c = code.toUpperCase();
  return (
    <svg
      viewBox="0 0 16 11"
      className="w-[16px] h-[11px] flex-none border border-[#bbbbbb] rounded-[1px]"
      aria-label={title}
      role="img"
    >
      {c === "ID" && (
        <>
          <rect width="16" height="5.5" fill="#ce1126" />
          <rect y="5.5" width="16" height="5.5" fill="#ffffff" />
        </>
      )}
      {c === "PL" && (
        <>
          <rect width="16" height="5.5" fill="#ffffff" />
          <rect y="5.5" width="16" height="5.5" fill="#dc143c" />
        </>
      )}
      {c === "NL" && (
        <>
          <rect width="16" height="3.66" fill="#ae1c28" />
          <rect y="3.66" width="16" height="3.67" fill="#ffffff" />
          <rect y="7.33" width="16" height="3.67" fill="#21468b" />
        </>
      )}
      {c === "DE" && (
        <>
          <rect width="16" height="3.66" fill="#000000" />
          <rect y="3.66" width="16" height="3.67" fill="#dd0000" />
          <rect y="7.33" width="16" height="3.67" fill="#ffce00" />
        </>
      )}
      {c === "FR" && (
        <>
          <rect width="5.33" height="11" fill="#002395" />
          <rect x="5.33" width="5.34" height="11" fill="#ffffff" />
          <rect x="10.67" width="5.33" height="11" fill="#ed2939" />
        </>
      )}
      {c === "JP" && (
        <>
          <rect width="16" height="11" fill="#ffffff" />
          <circle cx="8" cy="5.5" r="3" fill="#bc002d" />
        </>
      )}
      {c === "TR" && (
        <>
          <rect width="16" height="11" fill="#e30a17" />
          <circle cx="6.5" cy="5.5" r="2.7" fill="#ffffff" />
          <circle cx="7.3" cy="5.5" r="2.1" fill="#e30a17" />
          <circle cx="9.6" cy="5.5" r="0.8" fill="#ffffff" />
        </>
      )}
      {c === "CN" && (
        <>
          <rect width="16" height="11" fill="#de2910" />
          <circle cx="3.3" cy="3" r="1.4" fill="#ffde00" />
          <circle cx="5.6" cy="1.7" r="0.5" fill="#ffde00" />
          <circle cx="6.3" cy="3" r="0.5" fill="#ffde00" />
          <circle cx="5.6" cy="4.3" r="0.5" fill="#ffde00" />
        </>
      )}
      {c === "IN" && (
        <>
          <rect width="16" height="3.66" fill="#ff9933" />
          <rect y="3.66" width="16" height="3.67" fill="#ffffff" />
          <rect y="7.33" width="16" height="3.67" fill="#138808" />
          <circle cx="8" cy="5.5" r="1.4" fill="none" stroke="#000080" strokeWidth="0.7" />
        </>
      )}
      {c === "SG" && (
        <>
          <rect width="16" height="5.5" fill="#ef3340" />
          <rect y="5.5" width="16" height="5.5" fill="#ffffff" />
          <circle cx="4" cy="2.8" r="1.6" fill="#ffffff" />
          <circle cx="4.7" cy="2.8" r="1.3" fill="#ef3340" />
        </>
      )}
      {c === "TH" && (
        <>
          <rect width="16" height="11" fill="#a51931" />
          <rect y="1.8" width="16" height="7.4" fill="#ffffff" />
          <rect y="3.5" width="16" height="4" fill="#2d2a4a" />
        </>
      )}
      {c === "PH" && (
        <>
          <rect width="16" height="5.5" fill="#0038a8" />
          <rect y="5.5" width="16" height="5.5" fill="#ce1126" />
          <polygon points="0,0 7,5.5 0,11" fill="#ffffff" />
          <circle cx="2.5" cy="5.5" r="1.2" fill="#fcd116" />
        </>
      )}
      {c === "US" && (
        <>
          <rect width="16" height="11" fill="#ffffff" />
          <rect y="0" width="16" height="1.4" fill="#b22234" />
          <rect y="2.8" width="16" height="1.4" fill="#b22234" />
          <rect y="5.6" width="16" height="1.4" fill="#b22234" />
          <rect y="8.4" width="16" height="1.4" fill="#b22234" />
          <rect width="7.2" height="5.8" fill="#3c3b6e" />
        </>
      )}
      {c === "MY" && (
        <>
          <rect width="16" height="11" fill="#ffffff" />
          <rect y="0" width="16" height="1.4" fill="#cc0001" />
          <rect y="2.8" width="16" height="1.4" fill="#cc0001" />
          <rect y="5.6" width="16" height="1.4" fill="#cc0001" />
          <rect y="8.4" width="16" height="1.4" fill="#cc0001" />
          <rect width="8" height="6" fill="#010066" />
          <circle cx="3.8" cy="3" r="1.6" fill="#ffcc00" />
          <circle cx="4.5" cy="3" r="1.3" fill="#010066" />
        </>
      )}
      {c === "GB" && (
        <>
          <rect width="16" height="11" fill="#012169" />
          <path d="M0,0 L16,11 M16,0 L0,11" stroke="#ffffff" strokeWidth="2.1" />
          <path d="M0,0 L16,11 M16,0 L0,11" stroke="#c8102e" strokeWidth="1" />
          <rect x="6.5" width="3" height="11" fill="#ffffff" />
          <rect y="4" width="16" height="3" fill="#ffffff" />
          <rect x="7" width="2" height="11" fill="#c8102e" />
          <rect y="4.5" width="16" height="2" fill="#c8102e" />
        </>
      )}
    </svg>
  );
}
