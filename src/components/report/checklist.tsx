import { STATUS_LABEL } from "@/lib/report/presentation";
import type { Category, CheckStatus } from "@/lib/report/schema";
import { EvidenceLinks } from "./evidence";

const COLOR: Record<CheckStatus, string> = {
  pass: "text-normal",
  partial: "text-caution",
  fail: "text-warning",
  unavailable: "text-muted-foreground",
  not_applicable: "text-muted-foreground",
  info: "text-muted-foreground",
};

/** Every check with its result, points and reason, like a line on a preflight checklist. */
export function Checklist({ category, limit, reasons = true }: { category: Category; limit?: number; reasons?: boolean }) {
  return (
    <ol className="space-y-5">
      {category.checks.slice(0, limit).map((check) => {
        const scored = check.status === "pass" || check.status === "partial" || check.status === "fail";
        return (
          <li key={check.id}>
            <div className="flex items-baseline gap-3">
              <span>{check.label}</span>
              <span className="leader" aria-hidden />
              <span className={`text-right font-mono text-sm ${COLOR[check.status]}`}>
                {STATUS_LABEL[check.status]}
                {scored && <span className="text-muted-foreground tabular-nums"> {check.earned}/{check.max}</span>}
              </span>
            </div>
            {reasons && (
              <div className="mt-1 max-w-prose space-y-1 text-sm text-muted-foreground">
                <p className="break-words">{check.explanation}</p>
                <EvidenceLinks items={check.evidence} />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
