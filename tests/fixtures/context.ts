import type { AnalysisContext, Analyzer } from "@/lib/analyzers/types";
import { runScan } from "@/lib/scan/run-scan";
import type { FakeResponse } from "./fake-upstream";
import { fakeFetch } from "./fake-fetch";
import { FIXTURE_NOW, type FixtureRepo } from "./repositories";

type Override = (url: string) => FakeResponse | undefined;

/** Collects the context through the real pipeline and hands it to one analyzer. */
export async function analyze(analyzer: Analyzer, repo: FixtureRepo, override?: Override, others: FixtureRepo[] = []) {
  let seen: AnalysisContext | undefined;
  await runScan(
    { owner: repo.owner, repo: repo.name },
    {
      fetch: fakeFetch([repo, ...others], override).fetch,
      now: FIXTURE_NOW,
      analyzers: [{ id: analyzer.id, label: analyzer.label, weight: analyzer.weight, analyze: (context) => ((seen = context), { checks: [], findings: [] }) }],
    },
  );
  if (!seen) throw new Error("no context");
  const { checks, findings } = analyzer.analyze(seen);
  return {
    checks,
    findings,
    status: Object.fromEntries(checks.map((c) => [c.id, c.status])),
    check: (id: string) => checks.find((c) => c.id === id),
    finding: (id: string) => findings.find((f) => f.id === id),
  };
}
