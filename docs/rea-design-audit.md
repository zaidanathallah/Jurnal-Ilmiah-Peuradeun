# REA Design & OJS 3 Architecture Audit: Jurnal Ilmiah Peuradeun

- **Target URL**: `https://www.journal.scadindependent.org/index.php/jipeuradeun`
- **Audit Tooling**: `morluto/rea` (`rea@7.1.0`) via headless Microsoft Edge (`Chromium 158.0.4370.61`) + Playwright computed-style inspection + live stylesheet & endpoint extraction
- **Platform Observed**: Open Journal Systems `3.4.0.9`
- **Audit Timestamp**: `2026-12-13`

---

## 1. Visual & Design System Tokens (Extracted from Live DOM & `styleSheet.css`)

### 1.1 Outer Canvas & Page Shell
- **`body`**: `background-color: #e6e6fa` (`rgb(230, 230, 250)`), tiled ornamental background texture (`Background_Body.png`), `font-family: "Noto Serif", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, ...`, base `14px` / `20.02px` line-height, text color `rgba(0, 0, 0, 0.87)`.
- **`.pkp_structure_page`**: Centered white container (`width: 1160px` on `1280px` desktop viewport; `60px` side margins), `background-color: #ffffff`, `box-shadow: 0px 0px 10px 0px rgba(0, 0, 0, 0.1)`.

### 1.2 Header Banner & Navigation Bar
- **`.pkp_structure_head`**: Full-container width (`1160px`), background `#000295`, renders full-bleed header banner `pageHeaderLogoImage_en.jpg` (`2400 x 360`, mobile fallback `jip-header-mobile-2.jpg`).
- **Top-Right Utility Links (`#navigationUserWrapper`)**: Floating over top-right of banner (`top: 10px; right: 2%`), pills `Register` and `Login` (`background: rgba(7, 5, 61, 0.45)`, `backdrop-filter: blur(3px)`, `#ffffff`, `border-radius: 999px`, `padding: 5px 12px`, Montserrat `13px` bold).
- **Primary Navigation Row (`.pkp_navigation_primary_row`)**:
  - Background: `#fbefc4` (cream gold), `border-top: 3px solid #c9a227`, `box-shadow: 0px 6px 14px -10px rgba(10, 14, 134, 0.45)`.
  - Items (`#navigationPrimary`): `HOME`, `About` (dropdown: `About the Journal`, `Journal Profile`, `Editorial Team`, `Reviewer`, `Submissions`, `Privacy Statement`, `Contact`), `Current`, `Archives`, `Focus and Scope`, `Editorial Policies`, `Publication Ethics`.
  - Active/Hover pill: `background: #0f14b6`, `color: #ffffff`, `border-radius: 999px`, Montserrat `13px` `700` uppercase, `padding: 8px clamp(6px, 0.85vw, 13px)`. Inactive text: `#0a0e86`.
  - Right-aligned `Search` pill (`a.pkp_search`): `background: #0f14b6`, `color: #ffffff`, gold search icon (`#f5d76e`), `border-radius: 999px`, `padding: 6px 14px`.

### 1.3 Two-Column Desktop Proportions (`.pkp_structure_content.has_sidebar`)
- **Main Column (`.pkp_structure_main`)**: `860px` (`74.14%` of `1160px`), `padding: 0 30px 90px` -> **`800px`** inner content width.
- **Right Sidebar (`.pkp_structure_sidebar`)**: `300px` (`25.86%` of `1160px`), `30px` padding -> **`240px`** inner block width.

### 1.4 Homepage Sections & Cards
1. **Hero Journal Profile Card (`#jip-glance.glance`)**:
   - Grid `150px` cover column + `minmax(0, 1fr)` metadata column, `20px` gap, `padding: 18px`, `border-radius: 18px`, `border: 1px solid #e4e2ec`, background `linear-gradient(90deg, #eceefc 0px, #eceefc 120px, #ffffff 120px)`.
   - Cover (`#jip-glance .cover`): `150px x 210px` (`3 / 4.2`), `border-radius: 8px`, gold outline ring `0 0 0 3px #c9a227` + `0 16px 28px -12px rgba(0, 0, 0, 0.45)` + `:target` lightbox (`#foto-cover`).
   - Metadata rows (`.f`): circular `#0f14b6` FontAwesome icon (`18px–22px`), `142px` label column (`Montserrat 10.5px 700 uppercase #0f14b6`), value column (`13.5px 700 #1d1d2b`), bottom border `1px solid #e4e2ec`. Indexed badges (`.ixs a`) styled as `#eceefc` pills with `#0a0e86` text.
2. **About Box (`.jip-home .about`)**: `background: #f7f7fd`, `border-radius: 14px`, `padding: 16px 18px`, `font-size: 14.5px`, justified Noto Serif prose.
3. **Indexed By Grid (`.ixhead` + `.logos`)**: Header with gold globe badge + `View all ->` navy pill; 5-column desktop (`3-col` mobile) grid of `64px`-tall white cards (`border-radius: 12px`, `border: 1px solid #e4e2ec`) housing 19 indexing logos.
4. **Current Issue Section (`section.current_issue`)**:
   - `h2` pill label with gold dot + ring (`CURRENT ISSUE`).
   - Issue title banner (`.current_issue_title`): `background: #eceefc`, `border-left: 4px solid #c9a227`, `border-radius: 0 12px 0 0`, Montserrat `clamp(18px, 2.4vw, 22px)` `#0f14b6`.
   - Published date chip (`.published`): white pill inside `.heading` (`border: 1px solid #c9cef7`, gold calendar icon).
   - Article Summary Cards (`.obj_article_summary`): white card (`border: 1px solid #e4e2ec`, `border-radius: 14px`, `padding: 13px 17px`, `box-shadow: 0 8px 18px -14px rgba(21, 15, 69, 0.28)`), CSS Grid `minmax(0, 1fr) auto` placing page range (`1491-1514`) in right column aligned with authors row, and hover lift with left gold accent bar.
   - **Action Badges**:
     - `ABSTRACT` (`.obj_galley_link.file`): outlined pill (`#ffffff` bg, `#0f14b6` text & `1.5px` border, `border-radius: 999px`, `padding: 4px 13px`, Montserrat `11.5px` bold).
     - `FULL PDF` (`.obj_galley_link.pdf`): filled pill (`#0f14b6` bg, `#ffffff` text, `1.5px solid #0f14b6`, `border-radius: 999px`, `padding: 4px 13px`, Montserrat `11.5px` bold).
     - Hover state on both: `background: #c9a227`, `border-color: #c9a227`, `color: #221864`, `transform: translateY(-2px)`.
   - `View All Issues` CTA (`.read_more`): solid `#0f14b6` pill -> gold hover.

### 1.5 Right Sidebar (`.jip-side` + `.block_web_feed`)
- Section Headers (`.sbh`): `background: #0f14b6`, `color: #ffffff`, `border-radius: 8px`, `box-shadow: inset 0 -3px 0 #c9a227`, `font-size: 10.5px` Montserrat bold uppercase, gold icon (`#f1d27a`).
- CTA Buttons (`.cta` — `Submit Paper`, `Become a Reviewer`): `min-height: 44px`, `#0f14b6` bg, `#ffffff` text, `border-radius: 8px`, `0 2px 0 #0a0e86`.
- Menu Links (`.sbm a`): `min-height: 34px`, white card (`box-shadow: 0 0 0 1px #dcdff3`, `border-radius: 8px`), `24x24` `#0f14b6` rounded icon square (`border-radius: 6px`), Montserrat `12px` `600`, right chevron.
- Sections in exact order: `Journal Rank` (SCImago), `Submit Paper` CTA, `Main Menu` (14 links), `Workflow` (4 links), `Guide for Author` (4 links), `Publisher`, `Indexed` (4 logos + `Other ->`), `Tool Recommendations` (2x2 grid: Mendeley, Grammarly, QuillBot, Turnitin), `Citation Analysis` (2 links), `Information` (3 links), `Become a Reviewer` CTA, `Visitor` (StatCounter + Flag Counter + `View Stats ->`), Instagram badge, `Latest publications` + `Feeds` (`Atom`, `RSS2`, `RSS1`).

### 1.6 Footer (`.pkp_structure_footer_wrapper`)
- Radial blue gradient (`#1f26c4 -> #0f14b6 -> #0a0e86 -> #07053d`), `border-top: 4px solid #c9a227`, `border-bottom: 6px solid #0f14b6`.
- 3-column grid (`1.5fr 1fr 1fr`): Journal brand & CC-BY-SA 4.0 license block | `Information` (4 links) | `Policies` (4 links), plus inverted white OJS/PKP badge at bottom-right and floating circular `to-top` button (`#221864`, hover `#c9a227`).

---

## 2. OJS 3 Route Map & Page Structures Audited via REA

| Route (`/index.php/jipeuradeun...`) | Live Status | Key Structure & Notes |
| --- | --- | --- |
| `/` (Homepage) | 200 | Hero Glance card, About box, 19 Indexing logos, Current Issue (`Vol. 14 No. 3 (2026)`) TOC, full Right Sidebar |
| `/issue/current` | 200 | Current Issue detail & TOC with `obj_issue_toc` cards |
| `/issue/archive` | 200 | Latest issue featured navy/gold banner card + 2-column archive grid |
| `/issue/view/[issueId]` | 200 | Issue TOC (`/issue/view/41` for Vol. 14 No. 3) with cover, published date, articles list |
| `/article/view/[articleId]` | 200 | Breadcrumb, `.page_title` banner, 2-col layout (`514px` `.main_entry` + `262px` `.entry_details`), Google Scholar `<meta name="citation_*">` & Dublin Core tags, author cards, DOI, keywords, abstract, references, galleys, Published date, Issue/Section card, CC-BY-SA license, How to Cite + CSL dropdown |
| `/article/view/[articleId]/[galleyId]` | 200 | Chromeless `<header class="header_view">` (`#0f14b6` top bar with Return arrow, title, Download button) + full-height PDF viewer container (`#pdfCanvasContainer`) |
| `/article/download/[articleId]/[galleyId]` | 200 | Direct PDF binary stream (`application/pdf`) & download counter |
| `/search` | 200 | Search input, Advanced Filters (`Published After`, `Published Before`, `By Author`), results list |
| `/search/authors` | OJS 3.4 removed (404 on live) | Implemented in clone as full Author Index grouped A–Z with article counts & links |
| `/about`, `/profile`, `/about/editorialTeam`, `/reviewer`, `/scope`, `/policies`, `/about/EditorialPolicies`, `/ethics`, `/authorguidelines`, `/about/submissions`, `/about/privacy`, `/about/contact`, `/indexed`, `/accredited`, `/plagiarism`, `/GenAIPolicies`, `/archiving`, `/repository`, `/charge`, `/integrity`, `/workflow`, `/reviewprocess`, `/publicationprocedure`, `/citationanalysis`, `/becomeareviewer`, `/information/readers`, `/information/authors`, `/information/librarians` | 200 | Styled with `.jip-pol`, `.jip-ag`, `.jip-team`, `.jip-flow`, `.jip-cit`, `.pkp_op_submissions`, `.pkp_op_contact` |
| `/oai` | 200 | OAI-PMH 2.0 XML (`Identify`, `ListMetadataFormats`, `ListSets`, `ListIdentifiers`, `ListRecords`, `GetRecord`) |
| `/gateway/plugin/WebFeedGatewayPlugin/{atom,rss2,rss}` | 200 | Atom 1.0, RSS 2.0, and RDF/RSS 1.0 feeds of latest published articles |
