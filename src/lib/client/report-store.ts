import type { RepoTarget } from "@/lib/github/url";
import { reportSchema, type Report } from "@/lib/report/schema";

/**
 * Reports live in the visitor's own tab. The server has no database, and a
 * report address opened elsewhere simply starts a new scan.
 */
const memory = new Map<string, Report | null>();

const keyOf = ({ owner, repo, ref }: RepoTarget) => `repopilot:${owner}/${repo}`.toLowerCase() + `@${ref ?? ""}`;

export function saveReport(target: RepoTarget, report: Report) {
  const key = keyOf(target);
  memory.set(key, report);
  try {
    sessionStorage.setItem(key, JSON.stringify(report));
  } catch {
    // Storage is full or blocked. The report is still there until the page reloads.
  }
}

/** Returns the same object every time, as React's external stores need. */
export function loadReport(target: RepoTarget): Report | null {
  const key = keyOf(target);
  const known = memory.get(key);
  if (known !== undefined) return known;
  let report: Report | null = null;
  try {
    const parsed = reportSchema.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null"));
    if (parsed.success) report = parsed.data;
  } catch {
    // Unreadable storage counts as no report.
  }
  memory.set(key, report);
  return report;
}
