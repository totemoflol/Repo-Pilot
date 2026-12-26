"use client";

import { Check, CircleAlert, Loader, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useScan, type StageState } from "@/hooks/use-scan";
import { reportPath } from "@/lib/client/paths";
import { saveReport } from "@/lib/client/report-store";
import type { ScanErrorCode } from "@/lib/errors";
import type { RepoTarget } from "@/lib/github/url";
import { STAGES } from "@/lib/scan/events";

const TITLES: Partial<Record<ScanErrorCode, string>> = {
  NOT_FOUND: "Repository not found",
  REF_NOT_FOUND: "Branch not found",
  EMPTY_REPOSITORY: "Nothing to scan yet",
  RATE_LIMITED: "GitHub's limit is reached",
  TOO_MANY_SCANS: "Too many scans at once",
  BAD_SERVER_TOKEN: "This server is not set up correctly",
  TIMEOUT: "The scan took too long",
  NETWORK: "Connection problem",
};
/** Trying again changes nothing about these. */
const FINAL = new Set<ScanErrorCode>(["INVALID_URL", "NOT_FOUND", "REF_NOT_FOUND", "EMPTY_REPOSITORY", "UNAVAILABLE_FOR_LEGAL_REASONS"]);

export function ScanProgress({ owner, repo, branch, fresh }: { owner: string; repo: string; branch?: string; fresh: boolean }) {
  const router = useRouter();
  const { stages, error, report, retry } = useScan({ owner, repo, ref: branch }, fresh);

  useEffect(() => {
    if (!report) return;
    const target: RepoTarget = { owner, repo, ...(branch ? { ref: branch } : {}) };
    saveReport(target, report);
    router.replace(reportPath(target));
  }, [report, owner, repo, branch, router]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl font-bold break-words sm:text-3xl">
        {error ? (TITLES[error.code] ?? "The scan failed") : <>Scanning <span className="text-primary">{owner}/{repo}</span></>}
      </h1>
      {error ? (
        <div role="alert" className="mt-4 max-w-prose">
          <p>{error.message}</p>
          {error.retryAt && <p className="mt-2 text-muted-foreground">Try again after {new Date(error.retryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            {!FINAL.has(error.code) && <Button onClick={retry}>Try again</Button>}
            <Button asChild variant={FINAL.has(error.code) ? "default" : "outline"}><Link href="/">Scan another repository</Link></Button>
          </div>
        </div>
      ) : (
        branch && <p className="mt-2 font-mono text-sm break-all text-muted-foreground">{branch}</p>
      )}

      <ol className="mt-12 border-t" aria-label="Scan stages" aria-live="polite">
        {STAGES.map(({ id, label }) => <Stage key={id} label={label} stage={stages[id]} stopped={error !== null} />)}
      </ol>
    </div>
  );
}

function Stage({ label, stage, stopped }: { label: string; stage?: StageState; stopped: boolean }) {
  const look = !stage
    ? { icon: <span className="size-1.5 rounded-full bg-border-strong" />, text: stopped ? "Not started" : "Waiting", color: "text-muted-foreground" }
    : {
        running: { icon: stopped ? <X /> : <Loader className="animate-spin" />, text: stopped ? "Stopped" : "Running", color: "text-primary" },
        done: { icon: <Check />, text: "Done", color: "text-normal" },
        partial: { icon: <TriangleAlert />, text: "Done with gaps", color: "text-caution" },
        failed: { icon: <CircleAlert />, text: "Failed", color: "text-warning" },
      }[stage.status];
  return (
    <li className="flex gap-4 border-b py-4">
      <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center [&_svg]:size-5 ${look.color}`}>{look.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <span className={stage ? "" : "text-muted-foreground"}>{label}</span>
          <span className="leader" aria-hidden />
          <span className={`font-mono text-sm whitespace-nowrap ${look.color}`}>
            {look.text}
            {stage?.seconds !== undefined && <span className="text-muted-foreground"> {stage.seconds.toFixed(1)}s</span>}
          </span>
        </div>
        {stage?.detail && <p className="mt-1 text-sm break-words text-muted-foreground">{stage.detail}</p>}
      </div>
    </li>
  );
}
