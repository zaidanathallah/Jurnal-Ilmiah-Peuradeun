# Pre-Deployment Security Audit & Penetration Test Report — Jurnal Ilmiah Peuradeun

**Date**: 2026-12-13  
**Scope**: Full-stack Next.js 15 App Router + Prisma ORM + MySQL (`jurnal_peuradeun`) + PDF Processing Pipeline (`pdf-lib` / `pdfjs-dist`)  
**Target Environment Tested**: `http://localhost:3000/index.php/jipeuradeun` (`npm run start`, `NODE_ENV=production`)

---

## 1. Executive Summary

A comprehensive Application Security (AppSec) audit, code hardening pass, dependency vulnerability review, and live active penetration test (`41` automated security assertions + end-to-end functional regression + Edge headless browser checks) were executed prior to production deployment.

All critical and high-risk application gaps discovered during code review were remediated, rebuilt, and verified on the running production server on port `3000`. All **41/41** active penetration tests and all end-to-end OJS 3 publishing checks passed against the MySQL backend, and full Git commit history (`957,592` diff bytes scanned) showed **0** leaked secrets or tracked sensitive files.

---

## 2. Audit Findings & Implemented Remediations

| # | Area | Finding Before Hardening | Remediation Applied | Files Modified |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Edge Middleware & Security Headers** | No `src/middleware.ts` existed; no `Content-Security-Policy`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, dotfile probe blocks, or Edge RBAC gating; default `X-Powered-By: Next.js` header exposed. | Added Edge middleware enforcing strict security headers (CSP allowing `'self'` iframe PDF galley without `'unsafe-eval'`), HSTS in production/HTTPS, dotfile & backup path blocking (`/.env`, `/.git`, `*.sql`, `*.db`, `*.bak`), conditional production HTTPS proxy redirect, strict same-origin CORS, and Edge JWT/RBAC gating. Disabled `X-Powered-By`. | `src/middleware.ts`, `src/lib/session-edge.ts`, `next.config.ts` |
| **2** | **File Upload Validation & Traversal** | Upload handlers accepted arbitrary extensions and contents without size caps or magic-byte checks; an `.exe` (`MZ`) or `.php` renamed to `.pdf` could pass extension checks. Also, a `16 MB` upload hit Next.js's default `10 MB` middleware body clone limit and returned `HTTP 500`. | Implemented `validateUploadedDocument` (15 MB max limit, dangerous/multi-extension rejection, MIME validation, `%PDF-` / `PK` magic-byte checks, rejection of `<?php`/`MZ`/`ELF`/`<script`/`<html`/`<svg` headers). Configured `experimental.middlewareClientMaxBodySize: "16mb"` + early `Content-Length` `413` checks. Hardened `storage.ts` with `path.resolve` boundary containment against `../` traversal. | `src/lib/security.ts`, `src/lib/storage.ts`, `next.config.ts`, `src/middleware.ts`, `src/app/api/articles/**` |
| **3** | **Input Validation (Zod) & SQL/Query Safety** | API handlers used manual string coercion without schema length/format checks; malformed JSON or invalid date query params (`/search?after=bad`) threw uncaught exceptions returning HTTP `500`; `GET /api/articles` exposed internal `filePath`/`manuscriptPath` on public queries; `GET /api/issues` exposed unpublished issues. | Created strict Zod schemas in `src/lib/validators.ts` for all APIs; added `parseSafeDate` to neutralize malformed query dates; verified 100% parameterized Prisma ORM usage (0 raw SQL); redacted internal storage paths on non-owner public article responses; filtered `GET /api/issues` to published issues for non-editorial callers. | `src/lib/validators.ts`, `src/app/api/**`, `src/app/index.php/jipeuradeun/search/page.tsx` |
| **4** | **RBAC & Auth Hardening** | Unauthenticated API requests returned `403` instead of `401`; public `/api/auth/register` allowed direct `REVIEWER` role assignment without editorial vetting; `PATCH /api/users` lacked role enum validation and self-deactivation protection; bcrypt cost was `10`; logout cookie missed `sameSite`/`secure` options. | Distinguished `401 Unauthorized` vs `403 Forbidden`; mapped `REVIEWER` self-registration safely to `AUTHOR` + pending `ReviewerApplication`; raised `min 8` password rule & bcrypt cost `12`; enforced `VALID_USER_ROLES` enum and prevented self-lockout; unified `HttpOnly`, `SameSite=Lax`, `Secure` session cookie attributes. *(Note: no self-service password reset endpoint exists; user status/roles are managed by Admins).* | `src/lib/auth.ts`, `src/app/api/auth/**`, `src/app/api/users/route.ts`, `src/app/index.php/jipeuradeun/user/register/page.tsx` |
| **5** | **XSS & HTML Sanitization** | `StaticEditorialView.tsx` and `about/submissions/page.tsx` rendered database HTML via `dangerouslySetInnerHTML` without an HTML sanitizer. | Integrated `sanitize-html` (`sanitizeEditorialHtml`) with an explicit allowlist of safe editorial tags/attributes, forcing `http`/`https`/`mailto` schemes and stripping `<script>`, `<iframe>`, `on*` handlers, and `javascript:` URIs. | `src/lib/security.ts`, `src/components/peuradeun/StaticEditorialView.tsx`, `src/app/index.php/jipeuradeun/about/submissions/page.tsx` |
| **6** | **CSRF Protection & Rate Limiting** | Mutating routes (`POST`, `PATCH`, `DELETE`) lacked `Origin`/`Referer`/`Sec-Fetch-Site` verification; auth and public endpoints lacked brute-force rate limiting. | Added `verifyCsrfOrigin` across all mutating endpoints (`POST`, `PATCH`, `DELETE`) and sliding-window `enforceRateLimit` on `/api/auth/login` (8/min), `/api/auth/register` (5/min), `/api/reviewer-applications` (5/min), and `/api/visitor` (60/min) returning HTTP `429` with `Retry-After`. | `src/lib/security.ts`, `src/app/api/**` |
| **7** | **Dependency Audit & Logging Hygiene** | `npm audit` flagged `pdfjs-dist` (`GHSA-hq66-cqwq-w95j`, high — arbitrary JS execution on malicious PDFs). Also, upgraded `pdfjs-dist` v6 removed `doc.destroy()`, triggering fallback warnings. | Upgraded `pdfjs-dist` to latest `6.x` (`npm audit` reduced from 7 -> 6; patching the active runtime PDF advisory) and updated `pdf-engine.ts` (`scanTask.destroy()`) with zero warnings. Added `safeApiError` & `[SECURITY]` audit logging redacting secrets/passwords/tokens and suppressing stack traces in `NODE_ENV=production`. | `package.json`, `package-lock.json`, `src/lib/pdf-engine.ts`, `src/lib/security.ts` |

*Note on APC / Participation Charge*: The `Participation Charge` page (`slug: charge`) is purely an informational static editorial policy document with no payment form or client-calculated fee inputs.

---

## 3. Verification & Penetration Test Evidence (`http://localhost:3000`)

All checks below ran directly against the production build (`npm run start`) connected to MySQL (`jurnal_peuradeun`):

### 3.1 Automated Security & Penetration Suite (`41 / 41 Passed`)
- **Unauthenticated Lockdown (RBAC)**:
  - `GET /index.php/jipeuradeun/manageIssues` -> `HTTP 307` redirect to `/login`
  - `GET /index.php/jipeuradeun/submissions` -> `HTTP 307` redirect to `/login`
  - `GET/PATCH /api/users`, `POST /api/issues`, `POST /api/articles`, `POST /api/articles/7/publish`, `DELETE /api/articles/7`, `POST /api/reviews` -> `HTTP 401 Unauthorized`
- **Non-Admin Privilege Escalation (`READER` & `AUTHOR`)**:
  - `POST /api/auth/register` with `"role": "ADMIN"` -> `HTTP 400` rejected by Zod schema
  - `READER` accessing `/manageIssues` -> `HTTP 307` redirect away
  - `READER` accessing `GET/PATCH /api/users`, `POST /api/issues`, `POST /api/articles/7/publish`, `DELETE /api/articles/7`, `POST /api/reviews` -> `HTTP 403 Forbidden`
  - `AUTHOR` calling `POST /api/articles/7/publish` -> `HTTP 403 Forbidden`
- **HTTP Headers, Cookie Attributes, CORS & CSRF**:
  - Response headers on `/index.php/jipeuradeun`: `Content-Security-Policy` (`default-src 'self'`, `frame-src 'self' blob:`, no `unsafe-eval`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Powered-By` absent.
  - Session `Set-Cookie`: `HttpOnly; SameSite=lax; Secure; Max-Age=604800; Path=/`.
  - Cross-origin `Origin: https://evil-attacker.example` rejected (`HTTP 403`), `Access-Control-Allow-Origin` wildcard `*` absent.
- **Dotfile & Backup Probes**:
  - `/.env`, `/.env.example`, `/.git/config`, `/prisma/dev.db`, `/dump.sql`, `/config.bak` -> `HTTP 404`.
- **Malicious Upload & Traversal Rejections**:
  - Disguised PHP script (`<?php ... ?>` named `shell.pdf`) -> `HTTP 400`
  - Windows PE executable (`MZ` header named `malware.pdf`) -> `HTTP 400`
  - Active script SVG (`xss.svg`) -> `HTTP 400`
  - Embedded multi-extension (`payload.php.pdf`) -> `HTTP 400`
  - Oversized `16 MB` PDF (`> 15 MB` limit) -> `HTTP 413`
  - Path traversal download (`..%2F..%2F.env`) -> `HTTP 400`
  - Valid PDF upload -> `HTTP 201`
- **XSS Neutralization & CSP Browser Verification (Microsoft Edge)**:
  - `<script>window.__xssTriggered=true;alert(1)</script>` injected via search query & manuscript title rendered as inert text; `dialogTriggered = false`, `__xssTriggered = false`.
  - Logged in via `/login` using `Secure` session cookie on `http://localhost:3000`; verified Editorial Dashboard & Inline PDF Galley (`iframe src="/index.php/jipeuradeun/article/download/7/7?inline=1"`) functioned cleanly without CSP violations.
- **Rate Limiting (`HTTP 429`)**:
  - Sequential failed logins on `/api/auth/login`: `401, 401, 401, 401, 401, 401, 429` (`Retry-After: 55s`).
  - Sequential requests to `/api/reviewer-applications`: `400, 400, 400, 400, 400, 429`.

### 3.2 `npm audit` Status
- Active runtime PDF parsing advisory (`pdfjs-dist` `GHSA-hq66-cqwq-w95j`, High) **resolved** via non-breaking upgrade to `pdfjs-dist` v6.x.
- Remaining `npm audit` output (`6 vulnerabilities: 1 moderate, 5 high`) consists strictly of transitive build/CLI tool advisories tied to major-version framework locks (`next@15.5.29` bundling `postcss <=8.5.22`, and `prisma@6.19.3` dev CLI bundling `@prisma/config` -> `deepmerge-ts`/`effect`), which require breaking major upgrades (`next@16.5.1` and `prisma@7.10.1`) and are not exposed as runtime user input handlers in production.

### 3.3 Security Log & Git History Hygiene
- Server logs emitted structured `[SECURITY]` JSON entries (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `INVALID_UPLOAD`, `FORBIDDEN_ACCESS`, `RATE_LIMIT_EXCEEDED`, `ARTICLE_PUBLISHED`) with passwords, tokens, and session cookies omitted.
- Full Git history scan (`git log -p --all`, `957,592` bytes) returned **0** secret pattern matches; `git ls-files` confirmed **0** tracked `.env`, `.db`, `.sqlite`, `.pem`, `.key`, or `storage/` files.
- Temporary test users, articles, and files were purged from MySQL `jurnal_peuradeun` after testing, restoring clean counts (`User: 4`, `Issue: 4`, `Article: 7`, `ArticleGalley: 7`, `CitationReference` for Article 7: `54`, `StaticPage: 29`).
