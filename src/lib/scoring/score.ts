import type { Analyzer, AnalyzerResult } from "@/lib/analyzers/types";
import type { Category, Check, Report } from "@/lib/report/schema";

/** Below this many assessable points a total would say more about the gaps than about the project. */
export const MIN_ASSESSED = 50;

const isScored = (check: Check) => check.status === "pass" || check.status === "partial" || check.status === "fail";
const round = (value: number) => Math.round(value * 10) / 10;

export function scoreCategory({ id, label, weight }: Pick<Analyzer, "id" | "label" | "weight">, { checks }: AnalyzerResult): Category {
  const scored = checks.filter(isScored);
  const earned = round(scored.reduce((sum, check) => sum + Math.min(check.earned, check.max), 0));
  const assessed = round(scored.reduce((sum, check) => sum + check.max, 0));
  const missing = checks.filter((check) => check.status === "unavailable" && check.max > 0).length;
  const summary =
    assessed === 0
      ? missing > 0 ? "Could not be assessed" : "Does not apply to this repository"
      : `${earned} of ${assessed} points${assessed < weight ? `. ${round(weight - assessed)} more ${weight - assessed === 1 ? "was" : "were"} not assessed` : ""}`;
  return { id, label, weight, earned, assessed, summary, checks };
}

/**
 * Points earned as a share of the points that could be judged. Gaps lower
 * neither the result nor raise it: they are left out and named.
 */
export function scoreReport(categories: Category[]): Report["score"] {
  const earned = round(categories.reduce((sum, category) => sum + category.earned, 0));
  const assessed = round(categories.reduce((sum, category) => sum + category.assessed, 0));
  if (assessed < MIN_ASSESSED) {
    return { overall: null, earned, assessed, explanation: `Only ${assessed} of 100 points could be assessed, too few for a fair total.` };
  }
  const explanation =
    assessed === 100
      ? `${earned} of 100 points.`
      : `${earned} of the ${assessed} points that could be assessed. The other ${round(100 - assessed)} are left out because the information was unavailable or does not apply.`;
  return { overall: Math.round((earned / assessed) * 100), earned, assessed, explanation };
}
