import { ScanError } from "@/lib/errors";
import { ACTIVITY_WINDOW_DAYS } from "@/lib/scan/limits";
import type { GitHubClient } from "./client";
import {
  branchSchema, commitSchema, commitsSchema, languagesSchema, matchingRefsSchema, pullsSchema, releasesSchema, repoSchema, rulesSchema,
} from "./schemas";
import { encodePath, type RepoTarget } from "./url";

/** A value that could be fetched, or the reason it could not. Never a silent default. */
export type Fetched<T> = { ok: true; value: T } | { ok: false; reason: string };

export async function attempt<T>(work: () => Promise<T>): Promise<Fetched<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof ScanError) return { ok: false, reason: error.message };
    throw error;
  }
}

export interface RepositoryInfo {
  owner: string;
  name: string;
  avatarUrl: string;
  description: string | null;
  fork: boolean;
  archived: boolean;
  createdAt: string;
  pushedAt: string | null;
  defaultBranch: string;
  stars: number;
  forks: number;
  /** GitHub counts pull requests as issues here. */
  openIssuesAndPulls: number;
  issuesEnabled: boolean;
  topics: string[];
  /** Licence GitHub detected on the default branch. NOASSERTION = a file it could not identify. */
  licenseSpdx: string | null;
}

export interface ResolvedRef {
  /** Branch, tag or commit as asked for. */
  name: string;
  kind: "branch" | "commit";
  sha: string;
  committedAt: string | null;
  /** Null for tags and commits, which cannot be protected this way. */
  protected: boolean | null;
}

export interface Activity {
  /** `more` = GitHub had further commits beyond the first hundred. */
  recentCommits: Fetched<{ count: number; byBots: number; more: boolean }>;
  releases: Fetched<{ tag: string; publishedAt: string | null; hasNotes: boolean }[]>;
  openPulls: Fetched<number>;
  languages: Fetched<Record<string, number>>;
  branchProtected: Fetched<boolean>;
}

const repoPath = (owner: string, repo: string) => `/repos/${owner}/${repo}`;

export async function fetchRepository(client: GitHubClient, target: RepoTarget): Promise<RepositoryInfo> {
  const missing = () =>
    new ScanError("NOT_FOUND", `${target.owner}/${target.repo} does not exist, or it is private. RepoPilot only scans public repositories.`);
  let data;
  try {
    ({ data } = await client.get(repoPath(target.owner, target.repo), repoSchema));
  } catch (error) {
    if (error instanceof ScanError && error.code === "NOT_FOUND") throw missing();
    throw error;
  }
  // The server's token may see private repositories. Visitors must not.
  if (data.private) throw missing();
  return {
    owner: data.owner.login,
    name: data.name,
    avatarUrl: data.owner.avatar_url,
    description: data.description,
    fork: data.fork,
    archived: data.archived,
    createdAt: data.created_at,
    pushedAt: data.pushed_at,
    defaultBranch: data.default_branch,
    stars: data.stargazers_count,
    forks: data.forks_count,
    openIssuesAndPulls: data.open_issues_count,
    issuesEnabled: data.has_issues,
    topics: data.topics ?? [],
    licenseSpdx: data.license ? (data.license.spdx_id ?? "NOASSERTION") : null,
  };
}

/** Finds the branch (or tag, or commit) a /tree/ address means. */
export async function resolveRef(client: GitHubClient, info: RepositoryInfo, ref?: string): Promise<ResolvedRef> {
  const base = repoPath(info.owner, info.name);
  let name = ref ?? info.defaultBranch;

  if (ref?.includes("/")) {
    // "feature/x/docs" may be branch "feature/x" with folder "docs": the longest existing branch wins.
    const first = ref.split("/")[0] ?? ref;
    const { data } = await client.get(`${base}/git/matching-refs/heads/${encodePath(first)}`, matchingRefsSchema);
    const match = data
      .map((entry) => entry.ref.replace(/^refs\/heads\//, ""))
      .filter((branch) => ref === branch || ref.startsWith(`${branch}/`))
      .sort((a, b) => b.length - a.length)[0];
    name = match ?? ref;
  }

  try {
    const { data } = await client.get(`${base}/branches/${encodePath(name)}`, branchSchema);
    return {
      name: data.name,
      kind: "branch",
      sha: data.commit.sha,
      committedAt: data.commit.commit.committer?.date ?? null,
      protected: data.protected,
    };
  } catch (error) {
    if (!(error instanceof ScanError) || error.code !== "NOT_FOUND") throw error;
    if (ref === undefined) throw new ScanError("EMPTY_REPOSITORY", "This repository has no commits yet, so there is nothing to scan.");
  }

  try {
    const { data } = await client.get(`${base}/commits/${encodeURIComponent(name)}`, commitSchema);
    return { name, kind: "commit", sha: data.sha, committedAt: data.commit.committer?.date ?? null, protected: null };
  } catch (error) {
    // GitHub answers 422 for a name that is no commit.
    if (error instanceof ScanError && (error.code === "NOT_FOUND" || error.code === "UPSTREAM")) {
      throw new ScanError("REF_NOT_FOUND", `${info.owner}/${info.name} has no branch, tag or commit called “${name}”.`);
    }
    throw error;
  }
}

export async function fetchActivity(client: GitHubClient, info: RepositoryInfo, ref: ResolvedRef, now: Date): Promise<Activity> {
  const base = repoPath(info.owner, info.name);
  const since = new Date(now.getTime() - ACTIVITY_WINDOW_DAYS * 86_400_000).toISOString();
  const [recentCommits, releases, openPulls, languages, branchProtected] = await Promise.all([
    attempt(async () => {
      const { data, lastPage } = await client.get(`${base}/commits?sha=${ref.sha}&since=${since}&per_page=100`, commitsSchema);
      return { count: data.length, byBots: data.filter((c) => c.author?.type === "Bot").length, more: lastPage > 1 };
    }),
    attempt(async () => {
      const { data } = await client.get(`${base}/releases?per_page=10`, releasesSchema);
      return data
        .filter((release) => !release.draft)
        .map((r) => ({ tag: r.tag_name, publishedAt: r.published_at, hasNotes: Boolean(r.body?.trim()) }));
    }),
    attempt(async () => {
      const { data, lastPage } = await client.get(`${base}/pulls?state=open&per_page=1`, pullsSchema);
      return data.length === 0 ? 0 : lastPage;
    }),
    attempt(async () => (await client.get(`${base}/languages`, languagesSchema)).data),
    attempt(async () => {
      if (ref.protected === null) throw new ScanError("NOT_FOUND", "Branch protection only exists for branches, and a tag or commit was scanned.");
      if (ref.protected) return true;
      // Rulesets protect branches too, without the older "protected" mark.
      const { data } = await client.get(`${base}/rules/branches/${encodePath(ref.name)}`, rulesSchema);
      return data.length > 0;
    }),
  ]);
  return { recentCommits, releases, openPulls, languages, branchProtected };
}
