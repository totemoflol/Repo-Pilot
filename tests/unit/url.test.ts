import { describe, expect, it } from "vitest";
import { ScanError } from "@/lib/errors";
import { blobUrl, isValidRef, parseRepoUrl } from "@/lib/github/url";

describe("parseRepoUrl", () => {
  it.each([
    ["https://github.com/vercel/next.js", { owner: "vercel", repo: "next.js" }],
    ["http://www.github.com/vercel/next.js/", { owner: "vercel", repo: "next.js" }],
    ["github.com/owner/repository", { owner: "owner", repo: "repository" }],
    ["  owner/repository  ", { owner: "owner", repo: "repository" }],
    ["owner/repository.git", { owner: "owner", repo: "repository" }],
    ["https://github.com/owner/repository.git", { owner: "owner", repo: "repository" }],
    ["https://github.com/owner/repository?tab=readme#usage", { owner: "owner", repo: "repository" }],
    ["https://github.com/owner/repository/tree/dev", { owner: "owner", repo: "repository", ref: "dev" }],
    ["https://github.com/owner/repository/tree/feature/a%23b", { owner: "owner", repo: "repository", ref: "feature/a#b" }],
  ])("reads %s", (input, expected) => {
    expect(parseRepoUrl(input)).toEqual(expected);
  });

  it.each([
    "", "hello", "https://github.com", "https://github.com/owner", "https://gitlab.com/owner/repo", "https://github.com.evil.test/owner/repo",
    "https://evil.test/github.com/owner/repo", "https://github.com@evil.test/owner/repo", "https://user:pass@github.com/owner/repo",
    "https://github.com:8443/owner/repo", "https://api.github.com/repos/owner/repo", "http://127.0.0.1/owner/repo", "http://169.254.169.254/latest/meta-data",
    "file:///etc/passwd", "javascript:alert(1)", "ftp://github.com/owner/repo", "https://github.com/settings/tokens", "https://github.com/-bad/repo",
    "https://github.com/owner/%2e%2e", "https://github.com/owner/re%2Fpo", "https://github.com/owner/repo/issues/1", "https://github.com/owner/repo/tree/",
    "https://github.com/owner/repo/tree/a%2F..%2Fb", "https://github.com/owner/repo/tree/%0d%0aHost:x", "https://github.com/%/repo", `owner/${"a".repeat(101)}`, "a".repeat(600),
  ])("refuses %j", (input) => {
    expect(() => parseRepoUrl(input)).toThrow(ScanError);
  });

  it("knows Git's rules for branch names", () => {
    for (const good of ["main", "release/1.x", "user/fix-#12", "v1.0.0"]) expect(isValidRef(good), good).toBe(true);
    for (const bad of ["", "a..b", "/a", "a/", "a//b", "a b", "a~1", "a^", "a:b", "a?b", "-a", "a.lock", ".a", "a/.b", "a@{1}", "a\\b"]) expect(isValidRef(bad), bad).toBe(false);
  });

  it("escapes paths in links", () => {
    expect(blobUrl("o", "r", "abc", "docs/a b#c?.md")).toBe("https://github.com/o/r/blob/abc/docs/a%20b%23c%3F.md");
  });
});
