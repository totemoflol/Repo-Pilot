import type { DependencyData } from "@/lib/dependencies/types";
import type { FileTree } from "@/lib/github/files";
import type { Activity, Fetched, RepositoryInfo, ResolvedRef } from "@/lib/github/repository";
import type { CategoryId, Check, Finding } from "@/lib/report/schema";

/**
 * Everything an analyzer may look at. It is collected before the analyzers
 * run, so they do no I/O and the same input always gives the same result.
 */
export interface AnalysisContext {
  now: Date;
  repo: RepositoryInfo;
  ref: ResolvedRef;
  tree: FileTree;
  /** Files of the account's shared ".github" repository. */
  sharedDefaults: Fetched<string[]>;
  /** Contents of the files that were read, by path. */
  contents: ReadonlyMap<string, Fetched<string>>;
  activity: Activity;
  dependencies: DependencyData;
}

export interface AnalyzerResult {
  checks: Check[];
  findings: Finding[];
}

export interface Analyzer {
  id: CategoryId;
  label: string;
  /** Points this category adds to the score of 100. The checks' `max` add up to it. */
  weight: number;
  analyze(context: AnalysisContext): AnalyzerResult;
}
