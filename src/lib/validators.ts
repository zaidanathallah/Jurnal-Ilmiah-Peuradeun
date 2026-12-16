import { z } from "zod";

export const VALID_USER_ROLES = [
  "ADMIN",
  "JOURNAL_MANAGER",
  "EDITOR_IN_CHIEF",
  "MANAGING_EDITOR",
  "SECTION_EDITOR",
  "REVIEWER",
  "AUTHOR",
  "READER",
] as const;

export const VALID_ARTICLE_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "ACCEPTED",
  "REVISION_REQUIRED",
  "REVISIONS_REQUIRED",
  "COPYEDITING",
  "PRODUCTION",
  "SCHEDULED",
  "PUBLISHED",
  "DECLINED",
] as const;

export const loginSchema = z.object({
  email: z.string().trim().min(1).max(191).optional(),
  username: z.string().trim().min(1).max(191).optional(),
  password: z.string().min(1).max(128),
}).refine((d) => Boolean(d.email || d.username), {
  message: "Email or username is required.",
});

export const registerSchema = z
  .object({
    givenName: z.string().trim().min(1, "Given Name is required.").max(120),
    familyName: z.string().trim().max(120).optional().default(""),
    affiliation: z.string().trim().min(1, "Affiliation is required.").max(500),
    country: z.string().trim().min(2, "Country is required.").max(100),
    email: z.string().trim().toLowerCase().email("Valid email address is required.").max(191),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9._-]{3,32}$/,
        "Username must be 3-32 characters containing only lowercase letters, numbers, '.', '_', or '-'."
      ),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128),
    repeatPassword: z.string().min(1, "Repeat password is required.").max(128),
    privacyConsent: z
      .boolean()
      .refine((v) => v === true, "You must agree to the privacy statement."),
    emailConsent: z.boolean().optional().default(false),
  })
  .refine((d) => d.password === d.repeatPassword, {
    message: "The passwords entered do not match.",
    path: ["repeatPassword"],
  });

export const lostPasswordRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email address is required.").max(191),
});

export const lostPasswordResetSchema = z
  .object({
    token: z.string().trim().min(32, "Invalid reset token.").max(200),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128),
    repeatPassword: z.string().min(1, "Repeat password is required.").max(128),
  })
  .refine((d) => d.password === d.repeatPassword, {
    message: "The passwords entered do not match.",
    path: ["repeatPassword"],
  });

const authorInputSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(191).optional().nullable().or(z.literal("")),
  affiliation: z.string().trim().max(500).optional().nullable(),
  country: z.string().trim().max(100).default("Indonesia"),
  orcid: z.string().trim().max(100).optional().nullable(),
  isCorresponding: z.boolean().optional(),
});

export const createArticleSchema = z.object({
  title: z.string().trim().min(3, "Article title is required.").max(1000),
  subtitle: z.string().trim().max(1000).optional().nullable(),
  abstract: z.string().trim().max(25000).default(""),
  section: z.string().trim().min(1).max(120).default("Articles"),
  keywords: z.union([z.array(z.string().trim().min(1).max(100)).max(20), z.string().max(1000)]).default([]),
  submitNow: z.boolean().optional(),
  status: z.enum(["DRAFT", "SUBMITTED"]).optional(),
  submissionStep: z.coerce.number().int().min(1).max(5).optional(),
  checklistAccepted: z.boolean().optional(),
  copyrightAccepted: z.boolean().optional(),
  commentsToEditor: z.string().trim().max(5000).optional().nullable(),
  authors: z.array(authorInputSchema).min(1).max(30).optional(),
  references: z.array(z.string().trim().min(1).max(2000)).max(500).optional(),
  referencesText: z.string().max(150000).optional(),
});

export const updateArticleSchema = z.object({
  title: z.string().trim().min(3).max(1000).optional(),
  subtitle: z.string().trim().max(1000).optional().nullable(),
  abstract: z.string().trim().max(25000).optional(),
  section: z.string().trim().min(1).max(120).optional(),
  keywords: z.union([z.array(z.string().trim().min(1).max(100)).max(20), z.string().max(1000)]).optional(),
  submissionStep: z.coerce.number().int().min(1).max(5).optional(),
  checklistAccepted: z.boolean().optional(),
  copyrightAccepted: z.boolean().optional(),
  commentsToEditor: z.string().trim().max(5000).optional().nullable(),
  status: z.enum(VALID_ARTICLE_STATUSES).optional(),
  doi: z.string().trim().max(250).optional().nullable(),
  pages: z.string().trim().regex(/^\d{1,6}(-\d{1,6})?$/).optional().nullable().or(z.literal("")),
  issueId: z.coerce.number().int().positive().optional().nullable(),
  authors: z.array(authorInputSchema).min(1).max(30).optional(),
  references: z.array(z.string().trim().min(1).max(2000)).max(500).optional(),
  referencesText: z.string().max(150000).optional(),
  fileKind: z.enum(["MANUSCRIPT", "GALLEY"]).optional(),
  logAction: z.string().trim().max(300).optional(),
  logNotes: z.string().trim().max(2000).optional(),
});

export const publishArticleSchema = z.object({
  issueId: z.coerce.number().int().positive().optional().nullable(),
  pages: z
    .string()
    .trim()
    .regex(/^\d{1,6}(-\d{1,6})?$/, "Invalid page range format (e.g. 2211-2244).")
    .optional(),
  doi: z.string().trim().max(250).optional(),
  doiSuffix: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._/-]{1,120}$/, "Invalid DOI suffix format.")
    .optional(),
  publishedAt: z.string().trim().max(40).optional(),
  addVisualStamp: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  galleyLabel: z.string().trim().min(1).max(60).optional(),
});

export const createIssueSchema = z.object({
  volume: z.coerce.number().int().min(1).max(999),
  number: z.coerce.number().int().min(1).max(24),
  year: z.coerce.number().int().min(1990).max(2100),
  title: z.string().trim().max(400).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
  coverImage: z
    .string()
    .trim()
    .max(450)
    .regex(/^\/(uploads|images)\/[a-zA-Z0-9._/-]+$/, "Invalid local cover path.")
    .optional()
    .nullable(),
  isCurrent: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  isPublished: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  publishedAt: z.string().trim().max(40).optional(),
});

export const updateIssueSchema = z.object({
  volume: z.coerce.number().int().min(1).max(999).optional(),
  number: z.coerce.number().int().min(1).max(24).optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional(),
  title: z.string().trim().min(3).max(400).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
  coverImage: z
    .string()
    .trim()
    .max(450)
    .regex(/^\/(uploads|images)\/[a-zA-Z0-9._/-]+$/, "Invalid local cover path.")
    .optional()
    .nullable(),
  isCurrent: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  isPublished: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  publishedAt: z.string().trim().max(40).optional().nullable(),
});

export const reviewActionSchema = z.object({
  action: z.enum(["assign", "submit_review"]).default("submit_review"),
  articleId: z.coerce.number().int().positive().optional(),
  reviewerId: z.string().trim().min(1).max(191).optional(),
  round: z.coerce.number().int().min(1).max(20).optional(),
  dueDate: z.string().trim().max(40).optional(),
  assignmentId: z.coerce.number().int().positive().optional(),
  recommendation: z
    .enum(["ACCEPT", "MINOR_REVISIONS", "MAJOR_REVISIONS", "REJECT"])
    .default("ACCEPT"),
  commentsToAuthor: z.string().trim().max(25000).default(""),
  commentsToEditor: z.string().trim().max(25000).default(""),
});

export const userPatchSchema = z.object({
  userId: z.string().trim().min(1).max(191),
  role: z.enum(VALID_USER_ROLES).optional(),
  isActive: z.boolean().optional(),
});

export const reviewerApplicationSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(200),
  email: z.string().trim().toLowerCase().email("Valid email is required.").max(191),
  affiliation: z.string().trim().min(2, "Affiliation is required.").max(500),
  country: z.string().trim().min(2).max(100).default("Indonesia"),
  orcid: z.string().trim().max(100).optional().nullable(),
  expertise: z.string().trim().min(2, "Expertise is required.").max(2000),
  bio: z.string().trim().max(5000).optional().nullable(),
});
