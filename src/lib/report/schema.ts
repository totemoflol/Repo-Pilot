import { z } from "zod";

/** The report's shape. The server builds it, the browser checks it, the Markdown export reads it. */
export const REPORT_VERSION = 1;

export const CATEGORY_IDS = ["documentation", "licence", "testing", "dependencies", "github", "maintenance"] as const;
export const SEVERITIES = ["critical", "warning", "recommendation"] as const;

const httpsUrl = z.string().regex(/^https:\/\//);

export const evidenceSchema = z.object({ label: z.string(), url: httpsUrl.optional() });

export const checkSchema = z.object({
  id: z.string(),
  label: z.string(),
  /**
   * unavailable = the information could not be obtained; not_applicable = the
   * question makes no sense here. Neither counts for or against the score.
   */
  status: z.enum(["pass", "partial", "fail", "unavailable", "not_applicable", "info"]),
  earned: z.number().min(0),
  max: z.number().min(0),
  explanation: z.string(),
  evidence: z.array(evidenceSchema),
});

export const findingSchema = z.object({
  id: z.string(),
  category: z.enum(CATEGORY_IDS),
  severity: z.enum(SEVERITIES),
  title: z.string(),
  description: z.string(),
  why: z.string(),
  fix: z.string(),
  evidence: z.array(evidenceSchema),
  docs: evidenceSchema.optional(),
});

export const categorySchema = z.object({
  id: z.enum(CATEGORY_IDS),
  label: z.string(),
  weight: z.number(),
  earned: z.number(),
  /** Points of the checks that could be judged. */
  assessed: z.number(),
  summary: z.string(),
  checks: z.array(checkSchema),
});

export const reportSchema = z.object({
  version: z.literal(REPORT_VERSION),
  generatedAt: z.string(),
  repository: z.object({
    owner: z.string(),
    name: z.string(),
    url: httpsUrl,
    avatarUrl: z.string(),
    description: z.string().nullable(),
    ref: z.string(),
    sha: z.string(),
    defaultBranch: z.string(),
    fork: z.boolean(),
    archived: z.boolean(),
    stars: z.number(),
    forks: z.number(),
    openIssues: z.number().nullable(),
    openPulls: z.number().nullable(),
    createdAt: z.string(),
    lastCommitAt: z.string().nullable(),
    licence: z.string().nullable(),
    topics: z.array(z.string()),
    fileCount: z.number(),
    fileListTruncated: z.boolean(),
  }),
  score: z.object({
    /** Null when too little could be assessed for a number to mean anything. */
    overall: z.number().min(0).max(100).nullable(),
    earned: z.number(),
    assessed: z.number(),
    explanation: z.string(),
  }),
  categories: z.array(categorySchema),
  findings: z.array(findingSchema),
  technologies: z.array(z.object({ name: z.string(), source: z.string() })),
  languages: z.array(z.object({ name: z.string(), percent: z.number() })),
  dependencies: z.array(
    z.object({
      name: z.string(),
      ecosystem: z.string(),
      manifest: z.string(),
      declared: z.string(),
      resolved: z.string().nullable(),
      latest: z.string().nullable(),
      state: z.enum(["current", "update", "behind", "unknown"]),
      /** Null when no advisory source could be asked. */
      advisories: z.number().nullable(),
      dev: z.boolean(),
    }),
  ),
  /** What the reader should know about gaps in this scan. */
  notes: z.array(z.string()),
});

export type Report = z.infer<typeof reportSchema>;
export type Category = z.infer<typeof categorySchema>;
export type CategoryId = (typeof CATEGORY_IDS)[number];
export type Check = z.infer<typeof checkSchema>;
export type CheckStatus = Check["status"];
export type Finding = z.infer<typeof findingSchema>;
export type Severity = (typeof SEVERITIES)[number];
export type Evidence = z.infer<typeof evidenceSchema>;
