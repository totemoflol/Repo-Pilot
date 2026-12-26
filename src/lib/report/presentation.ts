import type { CheckStatus, Severity } from "./schema";

/** Words shared by the page and the Markdown export. */
export const STATUS_LABEL: Record<CheckStatus, string> = {
  pass: "Pass",
  partial: "Partial",
  fail: "Fail",
  unavailable: "Unavailable",
  not_applicable: "Not applicable",
  info: "Info",
};

export const SEVERITY_LABEL: Record<Severity, { title: string; empty: string }> = {
  critical: { title: "Critical findings", empty: "No critical findings." },
  warning: { title: "Warnings", empty: "No warnings." },
  recommendation: { title: "Recommendations", empty: "No recommendations." },
};

export function verdict(score: number | null): string {
  if (score === null) return "Not enough data";
  if (score >= 90) return "Excellent shape";
  if (score >= 75) return "Good shape";
  if (score >= 55) return "Needs some work";
  if (score >= 35) return "Needs attention";
  return "Needs a lot of work";
}

export const formatDate = (iso: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso));
