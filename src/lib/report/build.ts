import { stateOf } from "@/lib/analyzers/dependencies";
import { detectLicence } from "@/lib/analyzers/licence";
import type { AnalysisContext, Analyzer, AnalyzerResult } from "@/lib/analyzers/types";
import { scoreCategory, scoreReport } from "@/lib/scoring/score";
import { plural } from "@/lib/utils";
import { REPORT_VERSION, SEVERITIES, type Report } from "./schema";
import { detectTechnologies, languageShares } from "./technologies";

/** Puts the analyzers' results together. Every value comes from the context; nothing is filled in. */
export function buildReport(context: AnalysisContext, results: { analyzer: Analyzer; result: AnalyzerResult }[], extraNotes: string[] = []): Report {
  const { repo, ref, tree, activity, dependencies } = context;
  const categories = results.map(({ analyzer, result }) => scoreCategory(analyzer, result));
  const findings = results
    .flatMap(({ result }) => result.findings)
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  const pulls = activity.openPulls.ok ? activity.openPulls.value : null;

  const notes = [...extraNotes];
  if (tree.truncated) notes.push("GitHub cut the file list of this very large repository short. Files deep in the tree may have been missed.");
  if (repo.fork) notes.push("This is a fork. Files and settings of the original project were not looked at.");
  if (!activity.languages.ok) notes.push(`Languages are missing: ${activity.languages.reason}`);
  if (dependencies.skipped > 0) notes.push(`${plural(dependencies.skipped, "dependency", "dependencies")} from local folders, git or other addresses could not be compared with a registry.`);
  if (dependencies.manifests.length > 0 && dependencies.unsupported.length > 0) notes.push(`Not read, because the format is not supported yet: ${dependencies.unsupported.join(", ")}.`);

  return {
    version: REPORT_VERSION,
    generatedAt: context.now.toISOString(),
    repository: {
      owner: repo.owner,
      name: repo.name,
      url: `https://github.com/${repo.owner}/${repo.name}`,
      avatarUrl: repo.avatarUrl,
      description: repo.description,
      ref: ref.name,
      sha: ref.sha,
      defaultBranch: repo.defaultBranch,
      fork: repo.fork,
      archived: repo.archived,
      stars: repo.stars,
      forks: repo.forks,
      openIssues: pulls === null || !repo.issuesEnabled ? null : Math.max(0, repo.openIssuesAndPulls - pulls),
      openPulls: pulls,
      createdAt: repo.createdAt,
      lastCommitAt: ref.committedAt,
      licence: detectLicence(context).ids.join(", ") || null,
      topics: repo.topics,
      fileCount: tree.files.length,
      fileListTruncated: tree.truncated,
    },
    score: scoreReport(categories),
    categories,
    findings,
    technologies: detectTechnologies(context),
    languages: activity.languages.ok ? languageShares(activity.languages.value) : [],
    dependencies: dependencies.dependencies.map((d) => ({
      name: d.name,
      ecosystem: d.ecosystem,
      manifest: d.manifest,
      declared: d.spec || "any",
      resolved: d.resolved,
      latest: d.latest.ok ? d.latest.value : null,
      state: stateOf(d),
      advisories: d.advisories.ok ? d.advisories.value.length : null,
      dev: d.dev,
    })),
    notes,
  };
}
