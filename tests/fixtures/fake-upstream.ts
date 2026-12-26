import { fixtures, FIXTURE_NOW, type FixtureRepo } from "./repositories";

export interface FakeResponse {
  status: number;
  body: string;
  headers?: Record<string, string>;
}

const json = (value: unknown, headers?: Record<string, string>): FakeResponse => ({ status: 200, body: JSON.stringify(value), headers });
const notFound: FakeResponse = { status: 404, body: '{"message":"Not Found"}' };
export const rateLimited: FakeResponse = {
  status: 403,
  body: '{"message":"API rate limit exceeded"}',
  headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1900000000" },
};
export const SHA = "a1b2c3d4".repeat(5);

const NPM_LATEST: Record<string, string> = { "tiny-tokens": "3.4.0", vitest: "4.1.2", typescript: "6.0.0", "photo-dates": "3.0.0", "old-args": "2.5.0", mocha: "11.0.0" };
const PYPI_LATEST: Record<string, string> = { requests: "2.32.0", flask: "3.1.0" };
const NPM_ADVISORIES: Record<string, unknown[]> = {
  "photo-dates": [{ id: 1, url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc", title: "Prototype pollution in photo-dates", severity: "high", vulnerable_versions: "<2.0.0" }],
  "old-args": [{ id: 2, url: "https://github.com/advisories/GHSA-dddd-eeee-ffff", title: "Slow regular expression in old-args", severity: "moderate", vulnerable_versions: "<2.1.0" }],
  "tiny-tokens": [{ id: 3, url: "https://github.com/advisories/GHSA-gggg-hhhh-jjjj", title: "Fixed long ago", severity: "critical", vulnerable_versions: "<1.0.0" }],
};

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

function commit(repo: FixtureRepo, now: Date, type = "User") {
  return { sha: SHA, commit: { committer: { date: daysAgo(now, repo.lastCommitDaysAgo ?? 0) } }, author: { type } };
}

function tree(paths: [string, string][], truncated = false) {
  return json({ truncated, tree: paths.map(([path, text]) => ({ path, mode: "100644", type: "blob", sha: SHA, size: Buffer.byteLength(text) })) });
}

function github(repo: FixtureRepo, rest: string, query: URLSearchParams, now: Date): FakeResponse {
  const branch = repo.defaultBranch ?? "main";
  const branches = [branch, ...(repo.otherBranches ?? [])];
  const empty = Object.keys(repo.files).length === 0;
  if (rest === "") {
    return json({
      name: repo.name, full_name: `${repo.owner}/${repo.name}`, private: repo.private ?? false,
      owner: { login: repo.owner, avatar_url: "https://avatars.githubusercontent.com/u/0" },
      description: repo.description ?? null, fork: false, archived: repo.archived ?? false,
      created_at: daysAgo(now, 1600), pushed_at: daysAgo(now, repo.lastCommitDaysAgo ?? 0), default_branch: branch,
      stargazers_count: 0, forks_count: 0, open_issues_count: repo.issuesAndPulls ?? 0, has_issues: true, size: 10, language: null,
      topics: [], license: repo.license ? { spdx_id: repo.license } : null,
    });
  }
  if (empty) return rest.startsWith("/branches/") ? notFound : { status: 409, body: "{}" };
  if (rest.startsWith("/branches/")) {
    const name = decodeURIComponent(rest.slice(10));
    return branches.includes(name) ? json({ name, commit: commit(repo, now), protected: repo.protected ?? false }) : notFound;
  }
  if (rest.startsWith("/git/matching-refs/heads/")) {
    return json(branches.filter((name) => name.startsWith(rest.slice(25))).map((name) => ({ ref: `refs/heads/${name}` })));
  }
  if (rest.startsWith("/git/trees/")) {
    const files = Object.entries(repo.files);
    if (!query.has("recursive")) return tree(files.filter(([path]) => !path.includes("/")));
    return repo.truncateAfter ? tree(files.slice(0, repo.truncateAfter), true) : tree(files);
  }
  if (rest === "/commits") {
    const { people, bots } = repo.commits ?? { people: 0, bots: 0 };
    return json([...Array(people).fill(commit(repo, now)), ...Array(bots).fill(commit(repo, now, "Bot"))]);
  }
  if (rest.startsWith("/commits/")) return rest === `/commits/${SHA}` ? json(commit(repo, now)) : { status: 422, body: "{}" };
  if (rest === "/releases") {
    return json((repo.releases ?? []).map((r) => ({ tag_name: r.tag, draft: false, prerelease: false, published_at: daysAgo(now, r.daysAgo), body: r.notes })));
  }
  if (rest === "/pulls") {
    const pulls = repo.pulls ?? 0;
    return json(pulls ? [{ number: 1 }] : [], pulls > 1 ? { link: `<https://api.github.com/x?per_page=1&page=${pulls}>; rel="last"` } : undefined);
  }
  if (rest === "/languages") return json(repo.languages ?? {});
  if (rest.startsWith("/rules/branches/")) return json([]);
  return notFound;
}

/** Answers like GitHub and the package registries would for the fixtures. */
export function fakeUpstream(raw: string, body?: string, repos: readonly FixtureRepo[] = fixtures, now: Date = FIXTURE_NOW): FakeResponse {
  const url = new URL(raw);
  const [, ...parts] = url.pathname.split("/");
  const find = (owner?: string, name?: string) => repos.find((r) => r.owner === owner && r.name === name);
  switch (url.hostname) {
    case "api.github.com": {
      const repo = find(parts[1], parts[2]);
      return repo ? github(repo, parts.length > 3 ? `/${parts.slice(3).join("/")}` : "", url.searchParams, now) : notFound;
    }
    case "raw.githubusercontent.com": {
      const text = find(parts[0], parts[1])?.files[decodeURIComponent(parts.slice(3).join("/"))];
      return text === undefined ? notFound : { status: 200, body: text };
    }
    case "registry.npmjs.org": {
      if (url.pathname.endsWith("/advisories/bulk")) {
        const names = Object.keys(JSON.parse(body ?? "{}") as object);
        return json(Object.fromEntries(names.filter((name) => NPM_ADVISORIES[name]).map((name) => [name, NPM_ADVISORIES[name]])));
      }
      const version = NPM_LATEST[decodeURIComponent(parts[0] ?? "")];
      return version ? json({ version }) : notFound;
    }
    case "pypi.org": {
      const version = PYPI_LATEST[parts[1] ?? ""];
      return version ? json({ info: { version } }) : notFound;
    }
    case "api.osv.dev": {
      if (url.pathname === "/v1/querybatch") {
        const { queries } = JSON.parse(body ?? "{}") as { queries: { package: { name: string } }[] };
        return json({ results: queries.map((q) => (q.package.name === "requests" ? { vulns: [{ id: "PYSEC-2099-1" }, { id: "GHSA-rrrr-qqqq-ssss" }] } : {})) });
      }
      if (url.pathname.endsWith("GHSA-rrrr-qqqq-ssss")) return json({ id: "GHSA-rrrr-qqqq-ssss", summary: "Credentials leak on redirect", aliases: ["PYSEC-2099-1"], database_specific: { severity: "MODERATE" } });
      return json({ id: "PYSEC-2099-1", aliases: ["GHSA-rrrr-qqqq-ssss"] });
    }
    default:
      return notFound;
  }
}
