import { describe, expect, it } from "vitest";
import { GitHubClient, lastPage } from "@/lib/github/client";
import { FileReader, FileTree, fetchSharedDefaults, fetchTree } from "@/lib/github/files";
import { fetchRepository, resolveRef } from "@/lib/github/repository";
import { fakeFetch } from "../fixtures/fake-fetch";
import { rateLimited, SHA, type FakeResponse } from "../fixtures/fake-upstream";
import { fixtures, wellKept } from "../fixtures/repositories";

const target = { owner: wellKept.owner, repo: wellKept.name };
const clientFor = (override?: (url: string) => FakeResponse | undefined, repos = fixtures, token?: string) => {
  const fake = fakeFetch(repos, override);
  return { client: new GitHubClient({ fetch: fake.fetch, token }), calls: fake.calls };
};
const status = (code: number, headers?: Record<string, string>) => () => ({ status: code, body: "{}", headers });

describe("GitHub errors", () => {
  it.each([
    [status(404), "NOT_FOUND"], [status(401), "BAD_SERVER_TOKEN"], [status(403), "FORBIDDEN"], [status(429), "RATE_LIMITED"],
    [status(403, { "retry-after": "30" }), "RATE_LIMITED"], [status(451), "UNAVAILABLE_FOR_LEGAL_REASONS"], [status(500), "UPSTREAM"],
    [() => ({ status: 200, body: "<html>" }), "UPSTREAM"], [() => ({ status: 200, body: '{"name":1}' }), "UPSTREAM"],
  ])("turns answer %# into %s", async (override, code) => {
    await expect(fetchRepository(clientFor(override).client, target)).rejects.toMatchObject({ code });
  });

  it("says when the rate limit ends", async () => {
    await expect(fetchRepository(clientFor(() => rateLimited).client, target)).rejects.toMatchObject({
      code: "RATE_LIMITED",
      retryAt: new Date(1_900_000_000_000).toISOString(),
    });
  });

  it("does not reveal private repositories the server's token can see", async () => {
    const { client } = clientFor(undefined, fixtures, "token");
    const hidden = await fetchRepository(client, { owner: "fixture-labs", repo: "secret-plans" }).catch((e: Error) => e.message);
    const missing = await fetchRepository(client, { owner: "fixture-labs", repo: "no-such-repo" }).catch((e: Error) => e.message);
    expect(hidden).toBe((missing as string).replace("no-such-repo", "secret-plans"));
  });

  it("sends the token to the API only", async () => {
    const { client, calls } = clientFor(undefined, fixtures, "token");
    await fetchRepository(client, target);
    await client.rawFile(target.owner, target.repo, SHA, "README.md", 1000);
    expect(calls[0]?.headers.authorization).toBe("Bearer token");
    expect(calls[1]?.url).toContain("raw.githubusercontent.com");
    expect(calls[1]?.headers.authorization).toBeUndefined();
  });

  it("reads page counts", () => {
    expect(lastPage('<https://api.github.com/r?per_page=1&page=2>; rel="next", <https://api.github.com/r?per_page=1&page=57>; rel="last"')).toBe(57);
    expect(lastPage(null)).toBe(1);
  });
});

describe("resolveRef", () => {
  const resolve = async (ref?: string, repo = target.repo) => {
    const { client } = clientFor();
    return resolveRef(client, await fetchRepository(client, { ...target, repo }), ref);
  };
  it("uses the default branch, a branch with a slash, and leaves out a folder behind it", async () => {
    expect(await resolve()).toMatchObject({ name: "main", kind: "branch", sha: SHA });
    expect(await resolve("feature/streaming")).toMatchObject({ name: "feature/streaming" });
    expect(await resolve("feature/streaming/src/deep")).toMatchObject({ name: "feature/streaming" });
  });
  it("accepts a commit", async () => {
    expect(await resolve(SHA)).toMatchObject({ kind: "commit", protected: null });
  });
  it("names what is missing", async () => {
    await expect(resolve("nope")).rejects.toMatchObject({ code: "REF_NOT_FOUND" });
    await expect(resolve(undefined, "nothing-yet")).rejects.toMatchObject({ code: "EMPTY_REPOSITORY" });
  });
});

describe("files", () => {
  it("adds the root folder when GitHub cuts the list short", async () => {
    const repo = { ...wellKept, truncateAfter: 1 };
    const tree = await fetchTree(clientFor(undefined, [repo]).client, repo.owner, repo.name, SHA);
    expect(tree.truncated).toBe(true);
    expect(tree.get("package.json")).toBeDefined();
    expect(tree.get("src/index.ts")).toBeUndefined();
  });

  it("reads the account's shared defaults, and treats none as none", async () => {
    const shared = { ...wellKept, name: ".github", files: { "SECURITY.md": "x" } };
    expect(await fetchSharedDefaults(clientFor(undefined, [shared]).client, wellKept.owner, "x")).toEqual({ ok: true, value: ["SECURITY.md"] });
    expect(await fetchSharedDefaults(clientFor().client, wellKept.owner, "x")).toEqual({ ok: true, value: [] });
    expect(await fetchSharedDefaults(clientFor(undefined, [{ ...shared, private: true }]).client, wellKept.owner, "x")).toEqual({ ok: true, value: [] });
    expect(await fetchSharedDefaults(clientFor(() => rateLimited).client, wellKept.owner, "x")).toMatchObject({ ok: false });
  });

  it("does not download large files, links or files that are not listed", async () => {
    const { client, calls } = clientFor();
    const tree = new FileTree([
      { path: "big.txt", size: 9_000_000, symlink: false },
      { path: "link", size: 5, symlink: true },
      { path: "README.md", size: 10, symlink: false },
    ]);
    const reader = new FileReader(client, { ...target, sha: SHA }, tree);
    for (const path of ["big.txt", "link", "other"]) expect(await reader.read(path)).toMatchObject({ ok: false });
    expect(calls).toHaveLength(0);
    expect(await reader.read("README.md")).toMatchObject({ ok: true });
    await reader.read("README.md");
    expect(calls).toHaveLength(1);
  });
});
