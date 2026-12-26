"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { scanPath } from "@/lib/client/paths";
import { loadReport } from "@/lib/client/report-store";
import type { RepoTarget } from "@/lib/github/url";
import { ReportView } from "./report-view";

const never = () => () => {};

/** Shows the report this tab holds. An address opened somewhere else is scanned first. */
export function ReportPage({ owner, repo, branch }: { owner: string; repo: string; branch?: string }) {
  const router = useRouter();
  const target: RepoTarget = { owner, repo, ...(branch ? { ref: branch } : {}) };
  const report = useSyncExternalStore(never, () => loadReport(target), () => undefined);
  const missing = report === null;
  const next = scanPath(target);
  useEffect(() => {
    if (missing) router.replace(next);
  }, [missing, next, router]);
  if (!report) return <p className="mx-auto max-w-6xl px-4 py-24 text-muted-foreground sm:px-6">Opening the report…</p>;
  return <ReportView report={report} target={target} />;
}
