import { analyzers } from "@/lib/analyzers";
import type { AnalysisContext, Analyzer, AnalyzerResult } from "@/lib/analyzers/types";
import { inspectDependencies, readManifests } from "@/lib/dependencies/inspect";
import { ScanError } from "@/lib/errors";
import { GitHubClient } from "@/lib/github/client";
import { fetchSharedDefaults, fetchTree, FileReader } from "@/lib/github/files";
import { fetchActivity, fetchRepository, resolveRef, type Fetched } from "@/lib/github/repository";
import { validateTarget, type RepoTarget } from "@/lib/github/url";
import { mapPool } from "@/lib/net/pool";
import { safeFetch, type SafeFetch } from "@/lib/net/safe-fetch";
import { buildReport } from "@/lib/report/build";
import type { Report } from "@/lib/report/schema";
import { plural } from "@/lib/utils";
import type { ScanEvent, StageId, StageStatus } from "./events";
import { PATTERNS, pickFile } from "./key-files";
import { LIMITS } from "./limits";

export interface ScanOptions {
  token?: string;
  signal?: AbortSignal;
  onEvent?: (event: ScanEvent) => void;
  /** Replaced in tests. */
  fetch?: SafeFetch;
  now?: Date;
  analyzers?: readonly Analyzer[];
}

type Outcome = { status?: Extract<StageStatus, "done" | "partial">; detail: string };

/**
 * One scan from address to report. Without the repository and its file list
 * there is no scan, so those stages may fail it. Anything else that cannot be
 * fetched is carried along as a gap and shows up as "unavailable".
 */
export async function runScan(input: RepoTarget, options: ScanOptions = {}): Promise<Report> {
  const target = validateTarget(input);
  const { onEvent, now = new Date(), fetch = safeFetch } = options;
  const timeout = AbortSignal.timeout(LIMITS.scanTimeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const client = new GitHubClient({ token: options.token, signal, fetch });

  async function stage<T>(id: StageId, work: () => Promise<T>, describe: (result: T) => Outcome): Promise<T> {
    signal.throwIfAborted();
    onEvent?.({ type: "stage", id, status: "running" });
    try {
      const result = await work();
      const { status = "done", detail } = describe(result);
      onEvent?.({ type: "stage", id, status, detail });
      return result;
    } catch (error) {
      const failure = timeout.aborted && !options.signal?.aborted ? new ScanError("TIMEOUT", "The scan took too long and was stopped.") : error;
      onEvent?.({ type: "stage", id, status: "failed", detail: failure instanceof ScanError ? failure.message : undefined });
      throw failure;
    }
  }

  const { repo, ref } = await stage(
    "repository",
    async () => {
      const info = await fetchRepository(client, target);
      return { repo: info, ref: await resolveRef(client, info, target.ref) };
    },
    (found) => ({ detail: `${found.repo.owner}/${found.repo.name} at ${found.ref.name}, commit ${found.ref.sha.slice(0, 7)}` }),
  );

  const { tree, sharedDefaults } = await stage(
    "files",
    async () => {
      const [files, shared] = await Promise.all([fetchTree(client, repo.owner, repo.name, ref.sha), fetchSharedDefaults(client, repo.owner, repo.name)]);
      return { tree: files, sharedDefaults: shared };
    },
    (found) => ({
      status: found.tree.truncated || !found.sharedDefaults.ok ? "partial" : "done",
      detail: `${plural(found.tree.files.length, "file")}${found.tree.truncated ? ", list cut short by GitHub" : ""}`,
    }),
  );

  const activity = await stage(
    "activity",
    () => fetchActivity(client, repo, ref, now),
    (found) => {
      // A tag or commit has no branch protection. That is no failure.
      const gaps = Object.entries(found).filter(([key, value]) => !value.ok && !(key === "branchProtected" && ref.kind === "commit")).length;
      return gaps ? { status: "partial", detail: `${plural(gaps, "source")} could not be read` } : { detail: "Commits, releases, pull requests, languages and branch rules" };
    },
  );

  const reader = new FileReader(client, { owner: repo.owner, repo: repo.name, sha: ref.sha }, tree);
  const { contents, manifests } = await stage(
    "contents",
    async () => {
      const readme = pickFile(tree, PATTERNS.readme);
      const paths = [
        ...(readme ? [readme] : []),
        ...tree.filter(PATTERNS.licence).slice(0, 5).map((file) => file.path),
        ...tree.filter(PATTERNS.workflow).slice(0, LIMITS.workflowFiles).map((file) => file.path),
        ...tree.filter(PATTERNS.otherCi).map((file) => file.path),
      ];
      const [read, found] = await Promise.all([
        mapPool(paths, LIMITS.parallelRequests, async (path): Promise<[string, Fetched<string>]> => [path, await reader.read(path)]),
        readManifests(tree, reader),
      ]);
      return { contents: new Map(read), manifests: found };
    },
    (found) => {
      const results = [...found.contents.values(), ...found.manifests.manifests.map((m) => m.parsed)];
      const failed = results.filter((result) => !result.ok).length;
      return { status: failed ? "partial" : "done", detail: `${plural(results.length - failed, "file")} read${failed ? `, ${failed} could not be read` : ""}` };
    },
  );

  const dependencies = await stage(
    "dependencies",
    () => inspectDependencies(manifests, reader, { fetch, signal }),
    ({ dependencies: list }) => {
      if (list.length === 0) return { detail: "No registry dependencies to look up" };
      const gaps = list.filter((d) => !d.latest.ok || (d.checkedVersion && !d.advisories.ok)).length;
      return {
        status: gaps ? "partial" : "done",
        detail: `${plural(list.length, "direct dependency", "direct dependencies")}${gaps ? `, ${gaps} with missing information` : ""}`,
      };
    },
  );

  const context: AnalysisContext = { now, repo, ref, tree, sharedDefaults, contents, activity, dependencies };
  const used = options.analyzers ?? analyzers;
  const { results } = await stage(
    "analysis",
    async () => {
      const failed: string[] = [];
      const done = used.map((analyzer) => {
        try {
          return { analyzer, result: analyzer.analyze(context) };
        } catch (error) {
          console.error(`Analyzer "${analyzer.id}" failed`, error);
          failed.push(analyzer.label);
          return { analyzer, result: failedAnalysis(analyzer) };
        }
      });
      return { results: done, broken: failed };
    },
    (found) => ({
      status: found.broken.length ? "partial" : "done",
      detail: `${plural(found.results.reduce((sum, { result }) => sum + result.checks.length, 0), "check")}${found.broken.length ? `, failed: ${found.broken.join(", ")}` : ""}`,
    }),
  );

  const notes = manifests.omitted > 0 ? [`${plural(manifests.omitted, "further dependency manifest was", "further dependency manifests were")} not read.`] : [];
  return stage(
    "report",
    async () => buildReport(context, results, notes),
    (report) => ({ detail: `${plural(report.findings.length, "finding")}, ${report.score.assessed} of 100 points assessed` }),
  );
}

/** A fault in one analyzer costs its category, not the scan, and is never counted as a pass. */
function failedAnalysis(analyzer: Analyzer): AnalyzerResult {
  return {
    checks: [{ id: `${analyzer.id}-failed`, label: analyzer.label, status: "unavailable", earned: 0, max: analyzer.weight, explanation: "This analyzer failed inside RepoPilot, so the category was not assessed.", evidence: [] }],
    findings: [],
  };
}
