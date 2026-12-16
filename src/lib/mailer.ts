import nodemailer, { type Transporter } from "nodemailer";
import { prisma } from "./prisma";
import { BASE_PATH, JOURNAL_META } from "./ojs-constants";

export type OjsEmailType =
  | "REGISTRATION_CONFIRMATION"
  | "SUBMISSION_ACKNOWLEDGEMENT"
  | "NEW_SUBMISSION_ALERT"
  | "REVIEWER_INVITATION"
  | "EDITORIAL_DECISION"
  | "ARTICLE_PUBLISHED"
  | "PASSWORD_RESET"
  | "TEST_EMAIL";

export interface EmailAuthorTarget {
  fullName: string;
  email?: string | null;
  isCorresponding?: boolean;
}

const MAX_EMAIL_LOGS = 300;
const PLACEHOLDER_HOSTS = new Set(["", "smtp.example.com", "localhost.localdomain"]);
const PLACEHOLDER_PASSWORDS = new Set(["", "replace-with-smtp-password", "changeme"]);

let cachedEtherealAccount: { user: string; pass: string } | null = null;

export function getAppBaseUrl(): string {
  const raw = (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://journal.scadindependent.com"
  ).trim();
  return raw.replace(/\/+$/, "");
}

export function getJournalHomeUrl(): string {
  return `${getAppBaseUrl()}${BASE_PATH}`;
}

export function getPublicSmtpSummary() {
  const host = (process.env.SMTP_HOST || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();
  const user = (process.env.SMTP_USER || "").trim();
  const port = Number(process.env.SMTP_PORT || "587") || 587;
  const secure = process.env.SMTP_SECURE === "true";
  const fromName = (process.env.SMTP_FROM_NAME || "Jurnal Ilmiah Peuradeun (JIP)").trim();
  const fromEmail = (process.env.SMTP_FROM_EMAIL || "info.jip@scadindependent.com").trim();
  const configured =
    Boolean(host && user && pass) &&
    !PLACEHOLDER_HOSTS.has(host.toLowerCase()) &&
    !PLACEHOLDER_PASSWORDS.has(pass);

  return {
    configured,
    mode: configured ? "SMTP" : "ETHEREAL_OR_LOCAL_LOG",
    host: host || "(auto Ethereal / Local Log fallback)",
    port,
    secure,
    user: user || "(none)",
    fromName,
    fromEmail,
    appBaseUrl: getAppBaseUrl(),
  };
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeRecipients(emails: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const raw of emails) {
    const clean = (raw || "").trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      valid.push(clean);
    }
  }
  return valid;
}

function renderOjsEmailHtml(opts: {
  heading: string;
  badge: string;
  bodyParagraphsHtml: string[];
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const homeUrl = getJournalHomeUrl();
  const ctaHtml =
    opts.ctaLabel && opts.ctaUrl
      ? `<div style="margin:24px 0 18px;"><a href="${escapeHtml(
          opts.ctaUrl
        )}" style="display:inline-block;background:#0f14b6;color:#ffffff;font-family:Montserrat,Arial,sans-serif;font-size:13px;font-weight:700;text-decoration:none;padding:11px 22px;border-radius:999px;border-bottom:2px solid #c9a227;">${escapeHtml(
          opts.ctaLabel
        )}</a></div>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#eceefc;font-family:Georgia,'Times New Roman',serif;color:#1d1d2b;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #dcdde6;border-radius:14px;overflow:hidden;box-shadow:0 10px 24px -14px rgba(15,20,182,0.35);">
    <div style="background:linear-gradient(135deg,#07053d 0%,#0f14b6 75%,#1f26c4 100%);padding:20px 24px;border-bottom:4px solid #c9a227;">
      <div style="font-family:Montserrat,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#f5d76e;">${escapeHtml(
        opts.badge
      )}</div>
      <div style="font-family:Montserrat,Arial,sans-serif;font-size:19px;font-weight:700;color:#ffffff;margin-top:4px;">${escapeHtml(
        JOURNAL_META.title
      )}</div>
      <div style="font-size:12.5px;font-style:italic;color:#c9cef7;margin-top:2px;">${escapeHtml(
        JOURNAL_META.subtitle
      )} · ISSN: ${JOURNAL_META.issnPrint} (P) · ${JOURNAL_META.issnOnline} (E)</div>
    </div>
    <div style="padding:24px;font-size:14.5px;line-height:1.68;color:#1d1d2b;">
      <h2 style="margin:0 0 14px;font-family:Montserrat,Arial,sans-serif;font-size:16px;color:#0f14b6;border-left:4px solid #c9a227;padding-left:10px;">${escapeHtml(
        opts.heading
      )}</h2>
      ${opts.bodyParagraphsHtml.join("\n")}
      ${ctaHtml}
    </div>
    <div style="background:#f7f7fd;border-top:1px solid #e4e2ec;padding:14px 24px;font-family:Montserrat,Arial,sans-serif;font-size:11.5px;color:#5d5f73;">
      <div>Published by <strong>${escapeHtml(JOURNAL_META.publisher)}</strong></div>
      <div style="margin-top:4px;"><a href="${escapeHtml(homeUrl)}" style="color:#0f14b6;text-decoration:none;font-weight:600;">${escapeHtml(
    homeUrl
  )}</a></div>
    </div>
  </div>
</body>
</html>`;
}

async function pruneEmailLogs() {
  try {
    const total = await prisma.emailLog.count();
    if (total <= MAX_EMAIL_LOGS) return;
    const cutoff = await prisma.emailLog.findMany({
      select: { id: true },
      orderBy: [{ sentAt: "desc" }, { id: "desc" }],
      skip: MAX_EMAIL_LOGS - 1,
      take: 1,
    });
    const cutoffId = cutoff[0]?.id;
    if (cutoffId) {
      await prisma.emailLog.deleteMany({
        where: { id: { lt: cutoffId } },
      });
    }
  } catch {
    // Non-fatal pruning failure
  }
}

async function resolveTransporter(): Promise<{
  transporter: Transporter | null;
  mode: "SMTP" | "ETHEREAL" | "OFFLINE_SIM";
  error?: string;
}> {
  const cfg = getPublicSmtpSummary();
  if (cfg.configured) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    return { transporter, mode: "SMTP" };
  }

  try {
    if (!cachedEtherealAccount) {
      cachedEtherealAccount = await Promise.race([
        nodemailer.createTestAccount(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Ethereal account timeout")), 5000)
        ),
      ]);
    }
    const transporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: {
        user: cachedEtherealAccount.user,
        pass: cachedEtherealAccount.pass,
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    });
    return { transporter, mode: "ETHEREAL" };
  } catch (err) {
    return {
      transporter: null,
      mode: "OFFLINE_SIM",
      error: err instanceof Error ? err.message : "Ethereal unavailable",
    };
  }
}

export async function sendAndLogEmail(params: {
  type: OjsEmailType;
  articleId?: number | null;
  to: Array<string | null | undefined>;
  subject: string;
  text: string;
  html: string;
}): Promise<{
  status: "SENT" | "SIMULATED" | "FAILED";
  previewUrl: string | null;
  recipients: string[];
  errorMessage: string | null;
}> {
  const recipients = sanitizeRecipients(params.to);
  const cfg = getPublicSmtpSummary();

  if (recipients.length === 0) {
    await prisma.emailLog.create({
      data: {
        articleId: params.articleId ?? null,
        recipients: "(no valid recipient email)",
        subject: params.subject.slice(0, 490),
        type: params.type,
        status: "SIMULATED",
        errorMessage: "Skipped transport: no valid recipient email address provided.",
      },
    });
    await pruneEmailLogs();
    return {
      status: "SIMULATED",
      previewUrl: null,
      recipients: [],
      errorMessage: "No valid recipient email address provided.",
    };
  }

  let status: "SENT" | "SIMULATED" | "FAILED" = "SIMULATED";
  let previewUrl: string | null = null;
  let errorMessage: string | null = null;

  const resolved = await resolveTransporter();

  if (resolved.transporter) {
    try {
      const info = await resolved.transporter.sendMail({
        from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
        to: recipients.join(", "),
        subject: params.subject,
        text: params.text,
        html: params.html,
      });

      if (resolved.mode === "SMTP") {
        status = "SENT";
      } else {
        status = "SIMULATED";
        const ethUrl = nodemailer.getTestMessageUrl(info);
        previewUrl = typeof ethUrl === "string" ? ethUrl : null;
        if (!previewUrl) {
          errorMessage = "Simulated via Ethereal SMTP.";
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SMTP send error";
      if (resolved.mode === "SMTP") {
        status = "FAILED";
        errorMessage = msg.slice(0, 1000);
      } else {
        status = "SIMULATED";
        errorMessage = `Local simulation logged (Ethereal send unreachable: ${msg.slice(0, 300)})`;
      }
    }
  } else {
    status = "SIMULATED";
    errorMessage = `Local simulation logged (${resolved.error || "no SMTP credentials configured"})`;
  }

  await prisma.emailLog.create({
    data: {
      articleId: params.articleId ?? null,
      recipients: recipients.join(", "),
      subject: params.subject.slice(0, 490),
      type: params.type,
      status,
      errorMessage,
      previewUrl: previewUrl ? previewUrl.slice(0, 490) : null,
    },
  });
  await pruneEmailLogs();

  return { status, previewUrl, recipients, errorMessage };
}

/* =========================================================================
 * 5 Standard OJS Peuradeun Email Templates + Test Trigger
 * ========================================================================= */

export async function sendSubmissionAcknowledgementEmail(opts: {
  articleId: number;
  title: string;
  authors: EmailAuthorTarget[];
}) {
  const homeUrl = getJournalHomeUrl();
  const namesList =
    opts.authors
      .map((a) => a.fullName.trim())
      .filter(Boolean)
      .join(", ") || "Contributor";
  const recipientEmails = opts.authors.map((a) => a.email);
  const subject = "Submission Acknowledgement";

  const text = [
    `Dear Author's: ${namesList}`,
    "",
    `Thank you for submitting the article, "${opts.title}" to the Jurnal Ilmiah Peuradeun.`,
    "",
    "We thank you for submitting your valuable work to the Jurnal Ilmiah Peuradeun (JIP).",
    "",
    "If you have any questions, please contact me.",
    "",
    "Yours sincerely,",
    "Editorial Team",
    "Jurnal Ilmiah Peuradeun (JIP)",
    homeUrl,
  ].join("\n");

  const html = renderOjsEmailHtml({
    badge: "OJS Submission Acknowledgement",
    heading: `Submission Acknowledgement (#${opts.articleId})`,
    bodyParagraphsHtml: [
      `<p>Dear Author's: <strong>${escapeHtml(namesList)}</strong></p>`,
      `<p>Thank you for submitting the article, &ldquo;<strong>${escapeHtml(
        opts.title
      )}</strong>&rdquo; to the Jurnal Ilmiah Peuradeun.</p>`,
      `<p>We thank you for submitting your valuable work to the Jurnal Ilmiah Peuradeun (JIP).</p>`,
      `<p>If you have any questions, please contact me.</p>`,
      `<p style="margin-top:20px;">Yours sincerely,<br/><strong>Editorial Team</strong><br/>Jurnal Ilmiah Peuradeun (JIP)<br/><a href="${escapeHtml(
        homeUrl
      )}" style="color:#0f14b6;">${escapeHtml(homeUrl)}</a></p>`,
    ],
    ctaLabel: "View Submission Queue",
    ctaUrl: `${homeUrl}/submissions`,
  });

  return sendAndLogEmail({
    type: "SUBMISSION_ACKNOWLEDGEMENT",
    articleId: opts.articleId,
    to: recipientEmails,
    subject,
    text,
    html,
  });
}

export async function sendNewSubmissionEditorialAlert(opts: {
  articleId: number;
  title: string;
  authors: EmailAuthorTarget[];
  abstract?: string;
}) {
  const homeUrl = getJournalHomeUrl();
  const editors = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: ["EDITOR_IN_CHIEF", "MANAGING_EDITOR"] },
    },
    select: { email: true },
  });
  let editorEmails = editors.map((e) => e.email);
  if (editorEmails.length === 0) {
    const fallbackAdmin = await prisma.user.findFirst({
      where: { isActive: true, role: "ADMIN" },
      select: { email: true },
    });
    if (fallbackAdmin?.email) editorEmails = [fallbackAdmin.email];
  }

  const namesList = opts.authors.map((a) => a.fullName).join(", ");
  const excerpt = (opts.abstract || "").slice(0, 320);
  const subject = `[JIP Editorial Alert] New Submission #${opts.articleId}: ${opts.title.slice(0, 90)}`;

  const text = [
    "New Manuscript Submitted to Jurnal Ilmiah Peuradeun (JIP)",
    `Submission ID: #${opts.articleId}`,
    `Title: ${opts.title}`,
    `Authors: ${namesList}`,
    excerpt ? `Abstract Excerpt: ${excerpt}...` : "",
    "",
    `Review in Editorial Queue: ${homeUrl}/submissions`,
  ]
    .filter(Boolean)
    .join("\n");

  const html = renderOjsEmailHtml({
    badge: "Editorial Queue Alert",
    heading: `New Submission Received (#${opts.articleId})`,
    bodyParagraphsHtml: [
      `<p>A new manuscript has been submitted and awaits initial editorial screening:</p>`,
      `<div style="background:#f7f7fd;border-left:3px solid #0f14b6;padding:12px 14px;border-radius:8px;margin:12px 0;">
        <div><strong>Title:</strong> ${escapeHtml(opts.title)}</div>
        <div style="margin-top:4px;"><strong>Authors:</strong> ${escapeHtml(namesList)}</div>
        ${
          excerpt
            ? `<div style="margin-top:6px;font-size:13px;color:#5d5f73;">${escapeHtml(
                excerpt
              )}...</div>`
            : ""
        }
      </div>`,
    ],
    ctaLabel: "Open Editorial Dashboard",
    ctaUrl: `${homeUrl}/submissions`,
  });

  return sendAndLogEmail({
    type: "NEW_SUBMISSION_ALERT",
    articleId: opts.articleId,
    to: editorEmails,
    subject,
    text,
    html,
  });
}

export async function sendReviewerInvitationEmail(opts: {
  articleId: number;
  title: string;
  abstract: string;
  reviewerName: string;
  reviewerEmail: string;
  dueDate: Date;
}) {
  const homeUrl = getJournalHomeUrl();
  const dueStr = opts.dueDate.toISOString().slice(0, 10);
  const subject = `Review Request — Jurnal Ilmiah Peuradeun (#${opts.articleId})`;
  const absExcerpt = (opts.abstract || "").slice(0, 600);

  const text = [
    `Dear ${opts.reviewerName},`,
    "",
    `You have been invited to serve as a peer reviewer for Jurnal Ilmiah Peuradeun (JIP) on the following manuscript (#${opts.articleId}):`,
    "",
    `Title: ${opts.title}`,
    `Review Due Date: ${dueStr}`,
    "",
    absExcerpt ? `Abstract:\n${absExcerpt}${opts.abstract.length > 600 ? "..." : ""}` : "",
    "",
    `Please log in to record your recommendation and evaluation: ${homeUrl}/submissions`,
    "",
    "With thanks,",
    "Editorial Team — Jurnal Ilmiah Peuradeun (JIP)",
  ]
    .filter(Boolean)
    .join("\n");

  const html = renderOjsEmailHtml({
    badge: "Double-Blind Peer Review Invitation",
    heading: `Invitation to Review Manuscript #${opts.articleId}`,
    bodyParagraphsHtml: [
      `<p>Dear <strong>${escapeHtml(opts.reviewerName)}</strong>,</p>`,
      `<p>Based on your scholarly expertise, the Editorial Board invites you to evaluate the following submission for <strong>Jurnal Ilmiah Peuradeun</strong>:</p>`,
      `<div style="background:#f7f7fd;border:1px solid #dcdff3;border-radius:10px;padding:14px;margin:12px 0;">
        <div style="font-weight:700;color:#0f14b6;">${escapeHtml(opts.title)}</div>
        <div style="font-size:12px;color:#8a6a0e;margin-top:4px;font-weight:700;">Review Due Date: ${escapeHtml(
          dueStr
        )}</div>
        ${
          absExcerpt
            ? `<p style="margin:8px 0 0;font-size:13px;font-style:italic;color:#3c3e52;">${escapeHtml(
                absExcerpt
              )}${opts.abstract.length > 600 ? "..." : ""}</p>`
            : ""
        }
      </div>`,
      `<p>Please submit your evaluation through your OJS reviewer dashboard.</p>`,
    ],
    ctaLabel: "Access Peer Review Workspace",
    ctaUrl: `${homeUrl}/submissions`,
  });

  return sendAndLogEmail({
    type: "REVIEWER_INVITATION",
    articleId: opts.articleId,
    to: [opts.reviewerEmail],
    subject,
    text,
    html,
  });
}

export async function sendEditorialDecisionEmail(opts: {
  articleId: number;
  title: string;
  decision: "ACCEPTED" | "REVISION_REQUIRED" | "DECLINED";
  authors: EmailAuthorTarget[];
  notes?: string | null;
}) {
  const homeUrl = getJournalHomeUrl();
  const namesList =
    opts.authors
      .map((a) => a.fullName.trim())
      .filter(Boolean)
      .join(", ") || "Author";

  const labelMap: Record<"ACCEPTED" | "REVISION_REQUIRED" | "DECLINED", string> = {
    ACCEPTED: "Accept Submission",
    REVISION_REQUIRED: "Revisions Required",
    DECLINED: "Decline Submission",
  };
  const label = labelMap[opts.decision];
  const subject = `Editorial Decision (${label}) — Jurnal Ilmiah Peuradeun (#${opts.articleId})`;

  const text = [
    `Dear ${namesList},`,
    "",
    `We have reached a decision regarding your submission to Jurnal Ilmiah Peuradeun (JIP), "${opts.title}" (#${opts.articleId}).`,
    "",
    `Our decision is: ${label}`,
    opts.notes ? `\nEditor Notes:\n${opts.notes}` : "",
    "",
    `View full submission details: ${homeUrl}/submissions`,
    "",
    "Yours sincerely,",
    "Editorial Team",
    "Jurnal Ilmiah Peuradeun (JIP)",
  ]
    .filter(Boolean)
    .join("\n");

  const html = renderOjsEmailHtml({
    badge: "Editorial Decision Notification",
    heading: `Decision: ${label}`,
    bodyParagraphsHtml: [
      `<p>Dear <strong>${escapeHtml(namesList)}</strong>,</p>`,
      `<p>We have reached an editorial decision regarding your submission to <strong>Jurnal Ilmiah Peuradeun</strong>: &ldquo;<strong>${escapeHtml(
        opts.title
      )}</strong>&rdquo; (#${opts.articleId}).</p>`,
      `<p><strong>Decision Status:</strong> <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#eceefc;color:#0f14b6;font-weight:700;">${escapeHtml(
        label
      )}</span></p>`,
      opts.notes
        ? `<div style="background:#f7efd2;border-left:4px solid #c9a227;padding:10px 14px;border-radius:8px;margin:12px 0;"><strong>Editorial Comments:</strong><br/>${escapeHtml(
            opts.notes
          )}</div>`
        : "",
    ].filter(Boolean),
    ctaLabel: "Open Submission Details",
    ctaUrl: `${homeUrl}/submissions`,
  });

  return sendAndLogEmail({
    type: "EDITORIAL_DECISION",
    articleId: opts.articleId,
    to: opts.authors.map((a) => a.email),
    subject,
    text,
    html,
  });
}

export async function sendArticlePublishedEmail(opts: {
  articleId: number;
  title: string;
  authors: EmailAuthorTarget[];
  volume: number;
  number: number;
  year: number;
  pages?: string | null;
  doi?: string | null;
  galleyId?: number | null;
}) {
  const homeUrl = getJournalHomeUrl();
  const namesList =
    opts.authors
      .map((a) => a.fullName.trim())
      .filter(Boolean)
      .join(", ") || "Author";
  const articleUrl = `${homeUrl}/article/view/${opts.articleId}`;
  const pdfViewerUrl = opts.galleyId
    ? `${homeUrl}/article/view/${opts.articleId}/${opts.galleyId}`
    : articleUrl;
  const doiUrl = opts.doi ? `https://doi.org/${opts.doi}` : null;
  const issueLabel = `Vol. ${opts.volume} No. ${opts.number} (${opts.year})`;

  const subject = `Article Published (${issueLabel}) — Jurnal Ilmiah Peuradeun`;

  const text = [
    `Dear ${namesList},`,
    "",
    `Congratulations! Your article "${opts.title}" has been officially published in Jurnal Ilmiah Peuradeun (${issueLabel}).`,
    "",
    `Issue: ${issueLabel}`,
    opts.pages ? `Pages: ${opts.pages}` : "",
    doiUrl ? `DOI: ${doiUrl}` : "",
    `Article URL: ${articleUrl}`,
    `FULL PDF URL: ${pdfViewerUrl}`,
    "",
    "Thank you for contributing to Jurnal Ilmiah Peuradeun (JIP).",
    "",
    "Yours sincerely,",
    "Editorial Team",
    "Jurnal Ilmiah Peuradeun (JIP)",
    homeUrl,
  ]
    .filter(Boolean)
    .join("\n");

  const html = renderOjsEmailHtml({
    badge: "Publication Notification",
    heading: `Published in ${issueLabel}`,
    bodyParagraphsHtml: [
      `<p>Dear <strong>${escapeHtml(namesList)}</strong>,</p>`,
      `<p>Congratulations! Your article &ldquo;<strong>${escapeHtml(
        opts.title
      )}</strong>&rdquo; has been officially published in <strong>Jurnal Ilmiah Peuradeun (${escapeHtml(
        issueLabel
      )})</strong>.</p>`,
      `<div style="background:#f7f7fd;border:1px solid #dcdff3;border-radius:10px;padding:14px;margin:14px 0;font-size:13.5px;">
        <div><strong>Issue:</strong> ${escapeHtml(issueLabel)}</div>
        ${opts.pages ? `<div><strong>Pages:</strong> ${escapeHtml(opts.pages)}</div>` : ""}
        ${
          doiUrl
            ? `<div><strong>DOI:</strong> <a href="${escapeHtml(
                doiUrl
              )}" style="color:#0f14b6;">${escapeHtml(doiUrl)}</a></div>`
            : ""
        }
        <div style="margin-top:6px;"><strong>Article Link:</strong> <a href="${escapeHtml(
          articleUrl
        )}" style="color:#0f14b6;">${escapeHtml(articleUrl)}</a></div>
        <div><strong>FULL PDF Galley:</strong> <a href="${escapeHtml(
          pdfViewerUrl
        )}" style="color:#0f14b6;">${escapeHtml(pdfViewerUrl)}</a></div>
      </div>`,
    ],
    ctaLabel: "Read Published Article",
    ctaUrl: articleUrl,
  });

  return sendAndLogEmail({
    type: "ARTICLE_PUBLISHED",
    articleId: opts.articleId,
    to: opts.authors.map((a) => a.email),
    subject,
    text,
    html,
  });
}

export async function sendPasswordResetEmail(opts: {
  to: string;
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
}) {
  const homeUrl = getJournalHomeUrl();
  const subject = "Password Reset Request — Jurnal Ilmiah Peuradeun (JIP)";
  const text = [
    `Dear ${opts.fullName},`,
    "",
    "We received a request to reset the password for your Jurnal Ilmiah Peuradeun (JIP) account.",
    `Please use the single-use link below within ${opts.expiresMinutes} minutes to set a new password:`,
    "",
    opts.resetUrl,
    "",
    "If you did not request this password reset, you can safely ignore this message.",
    "",
    "Yours sincerely,",
    "Editorial Team",
    "Jurnal Ilmiah Peuradeun (JIP)",
    homeUrl,
  ].join("\n");

  const html = renderOjsEmailHtml({
    badge: "Account Security",
    heading: "Reset Your Password",
    bodyParagraphsHtml: [
      `<p>Dear <strong>${escapeHtml(opts.fullName)}</strong>,</p>`,
      `<p>We received a request to reset the password for your <strong>Jurnal Ilmiah Peuradeun (JIP)</strong> account.</p>`,
      `<p>Use the button below within <strong>${opts.expiresMinutes} minutes</strong>. For your security, this link can only be used once.</p>`,
      `<p style="font-size:12.5px;color:#5d5f73;word-break:break-all;">Direct link: <a href="${escapeHtml(
        opts.resetUrl
      )}" style="color:#0f14b6;">${escapeHtml(opts.resetUrl)}</a></p>`,
      `<p>If you did not request a password reset, please disregard this email.</p>`,
    ],
    ctaLabel: "Reset Password",
    ctaUrl: opts.resetUrl,
  });

  return sendAndLogEmail({
    type: "PASSWORD_RESET",
    articleId: null,
    to: [opts.to],
    subject,
    text,
    html,
  });
}

export async function sendRegistrationConfirmationEmail(opts: {
  to: string;
  fullName: string;
  username: string;
}) {
  const homeUrl = getJournalHomeUrl();
  const loginUrl = `${homeUrl}/login`;
  const subject = "User Registration — Jurnal Ilmiah Peuradeun (JIP)";
  const text = [
    `Dear ${opts.fullName},`,
    "",
    "You have now been registered as a user with Jurnal Ilmiah Peuradeun (JIP). We have included your username in this email, which you need for all work with this journal through its website.",
    "",
    `Username: ${opts.username}`,
    `Login URL: ${loginUrl}`,
    "",
    "If you have any questions or would like to update your profile, please log in and contact the Editorial Team.",
    "",
    "Thank you,",
    "Editorial Team",
    "Jurnal Ilmiah Peuradeun (JIP)",
    homeUrl,
  ].join("\n");

  const html = renderOjsEmailHtml({
    badge: "Account Registration Confirmation",
    heading: "Welcome to Jurnal Ilmiah Peuradeun (JIP)",
    bodyParagraphsHtml: [
      `<p>Dear <strong>${escapeHtml(opts.fullName)}</strong>,</p>`,
      `<p>You have successfully registered an account with <strong>Jurnal Ilmiah Peuradeun (JIP)</strong>. Please keep your username below for signing in, submitting manuscripts, or participating in peer review:</p>`,
      `<div style="background:#f7f7fd;border:1px solid #dcdff3;border-radius:10px;padding:14px;margin:14px 0;font-size:13.5px;">
        <div><strong>Username:</strong> ${escapeHtml(opts.username)}</div>
        <div style="margin-top:4px;"><strong>Journal Portal:</strong> <a href="${escapeHtml(
          loginUrl
        )}" style="color:#0f14b6;">${escapeHtml(loginUrl)}</a></div>
      </div>`,
      `<p>For your account security, we do not send passwords by email. If you ever forget your password, you may request a reset link from the login page.</p>`,
    ],
    ctaLabel: "Login to Journal Portal",
    ctaUrl: loginUrl,
  });

  return sendAndLogEmail({
    type: "REGISTRATION_CONFIRMATION",
    articleId: null,
    to: [opts.to],
    subject,
    text,
    html,
  });
}

export async function sendTestOjsEmail(opts: { to: string; triggeredBy: string }) {
  const homeUrl = getJournalHomeUrl();
  const subject = "[Test Email] Jurnal Ilmiah Peuradeun (JIP) SMTP Diagnostic";
  const text = `This is a test OJS notification triggered by ${opts.triggeredBy} from ${homeUrl}.`;
  const html = renderOjsEmailHtml({
    badge: "SMTP Diagnostic Test",
    heading: "OJS Mailer Configuration Test",
    bodyParagraphsHtml: [
      `<p>This diagnostic test email was sent successfully by <strong>${escapeHtml(
        opts.triggeredBy
      )}</strong>.</p>`,
      `<p>Configured Base URL: <code>${escapeHtml(homeUrl)}</code></p>`,
    ],
    ctaLabel: "Open Journal Homepage",
    ctaUrl: homeUrl,
  });

  return sendAndLogEmail({
    type: "TEST_EMAIL",
    articleId: null,
    to: [opts.to],
    subject,
    text,
    html,
  });
}
