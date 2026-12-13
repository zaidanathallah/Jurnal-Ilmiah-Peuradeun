# Jurnal Ilmiah Peuradeun — Full-Stack OJS 3 Clone

Full-stack clone of **Jurnal Ilmiah Peuradeun** (*The Indonesian Journal of the Social Sciences*, Publisher: **SCAD Independent**) with a 1:1 visual replication audited via **REA (`morluto/rea`)** and a complete OJS 3-compatible editorial management and auto-propagation publishing pipeline.

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Database & ORM**: Prisma ORM + MySQL 8.4 / MariaDB (`jurnal_peuradeun`, `utf8mb4_unicode_ci`)
- **Authentication & RBAC**: JWT session cookies (`jose`) + password hashing (`bcryptjs`) supporting `ADMIN`, `EDITOR_IN_CHIEF`, `MANAGING_EDITOR`, `SECTION_EDITOR`, `REVIEWER`, `AUTHOR`, and `READER`
- **PDF Processing Engine**: `pdf-lib` + `pdfjs-dist` for full-text search extraction, page counting, metadata stamping (`Vol. X, No. X, XXX`, `Pages`, `DOI`, `Published`), inline PDF viewer, and binary downloads
- **Academic Interoperability**: Google Scholar `<meta name="citation_*">` & Dublin Core tags, Atom / RSS 2.0 / RSS 1.0 web feeds, OAI-PMH 2.0 (`/index.php/jipeuradeun/oai`), BibTeX / RIS citation exports, and 6 citation format styles (`APA`, `IEEE`, `Chicago`, `Harvard`, `MLA`, `Vancouver`)

## Quick Start

> Untuk panduan lengkap langkah demi langkah khusus Windows + Laragon + HeidiSQL, lihat [PANDUAN-MENJALANKAN-LOKAL.md](./PANDUAN-MENJALANKAN-LOKAL.md).

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` for local MySQL (e.g. Laragon: `DATABASE_URL="mysql://root:@127.0.0.1:3306/jurnal_peuradeun"`) and replace `AUTH_SECRET` with a secure random 32+ character string. Create the database `jurnal_peuradeun` (`utf8mb4_unicode_ci`) if not already created.

3. **Initialize Prisma client, database schema, and seed data**:
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
   `prisma/seed.ts` automatically populates:
   - Demo RBAC accounts
   - 29 authentic Peuradeun editorial/policy pages from `prisma/data/static-pages.json`
   - Active issue **Vol. 14 No. 3 (2026): Jurnal Ilmiah Peuradeun** plus archive issues
   - Attached seed manuscript `./seed-manuscripts/Naskah Sectoral Transmission of Islamic Banking Financing to Real GDP - Insights from Indonesia and Malaysia .pdf` with extracted abstract, 7 keywords, 54 bibliography references, and stamped 33-page PDF galley (`DOI: 10.26811/jip.v14i3.2211`, pages `2211-2244`)

4. **Run the development or production server**:
   ```bash
   npm run dev
   # or
   npm run build
   npm start
   ```
   Open [http://localhost:3000/index.php/jipeuradeun](http://localhost:3000/index.php/jipeuradeun).

## Demo Credentials (Local Development)

| Role | Email | Password |
| :--- | :--- | :--- |
| Editor-in-Chief | `editor@peuradeun-demo.local` | `DemoEditor123!` |
| Admin / Journal Manager | `admin@peuradeun-demo.local` | `DemoAdmin123!` |
| Reviewer | `reviewer@peuradeun-demo.local` | `DemoReviewer123!` |
| Author | `author@peuradeun-demo.local` | `DemoAuthor123!` |

## Key OJS 3-Compatible Routes

- **Homepage / Journal Portal**: `/index.php/jipeuradeun`
- **Current Issue & Archives**: `/index.php/jipeuradeun/issue/current`, `/index.php/jipeuradeun/issue/archive`, `/index.php/jipeuradeun/issue/view/[issueId]`
- **Article Detail, Galley Viewer & PDF Download**: `/index.php/jipeuradeun/article/view/[articleId]`, `/index.php/jipeuradeun/article/view/[articleId]/[galleyId]`, `/index.php/jipeuradeun/article/download/[articleId]/[galleyId]`
- **Search, Author Index & Statistics**: `/index.php/jipeuradeun/search`, `/index.php/jipeuradeun/search/authors`, `/index.php/jipeuradeun/statistics`
- **5-Step Author Submission & Editorial Dashboard**: `/index.php/jipeuradeun/submissions`
- **Issue & User Management**: `/index.php/jipeuradeun/manageIssues`
- **OAI-PMH 2.0 & Feeds**: `/index.php/jipeuradeun/oai`, `/index.php/jipeuradeun/gateway/plugin/WebFeedGatewayPlugin/{atom,rss2,rss}`
- **Editorial Policies & Information Pages**: `/index.php/jipeuradeun/{about,profile,about/editorialTeam,reviewer,scope,policies,ethics,authorguidelines,about/submissions,about/privacy,about/contact,indexed,accredited,plagiarism,GenAIPolicies,archiving,repository,charge,integrity,workflow,reviewprocess,publicationprocedure,citationanalysis,becomeareviewer}`

## Project Structure

```text
├── docs/
│   └── rea-design-audit.md          # REA visual & DOM reverse-engineering audit
├── prisma/
│   ├── data/static-pages.json       # 29 editorial & policy pages
│   ├── schema.prisma                # OJS 3 relational data model
│   └── seed.ts                      # Database & seed PDF ingestion script
├── public/images/peuradeun/         # Header banners, cover, 19 indexers, tools, editorial photos
├── seed-manuscripts/                # Attached seed manuscript PDF
└── src/
    ├── app/
    │   ├── api/                     # Auth, articles, publish, issues, reviews, users, visitor stats
    │   └── index.php/jipeuradeun/   # Full OJS 3 App Router routes, feeds, and OAI-PMH endpoint
    ├── components/peuradeun/        # UI components matching Peuradeun layout and editorial suite
    ├── lib/                         # Auth JWT/RBAC, citations, PDF engine, storage, Prisma queries
    └── styles/peuradeun-tokens.json   # Extracted design system tokens
```
