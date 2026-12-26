import { describe, expect, it } from "vitest";
import { analyzers } from "@/lib/analyzers";
import { readCi, runsTests } from "@/lib/analyzers/ci-commands";
import { dependencyAnalyzer } from "@/lib/analyzers/dependencies";
import { documentationAnalyzer } from "@/lib/analyzers/documentation";
import { githubConfigAnalyzer } from "@/lib/analyzers/github-config";
import { licenceAnalyzer } from "@/lib/analyzers/licence";
import { identifyLicence } from "@/lib/analyzers/licence-text";
import { maintenanceAnalyzer } from "@/lib/analyzers/maintenance";
import { testingAnalyzer } from "@/lib/analyzers/testing";
import { analyze } from "../fixtures/context";
import { rateLimited } from "../fixtures/fake-upstream";
import { middling, neglected, wellKept, type FixtureRepo } from "../fixtures/repositories";

const withFiles = (repo: FixtureRepo, files: Record<string, string>, drop: string[] = []): FixtureRepo => ({
  ...repo,
  files: Object.fromEntries(Object.entries({ ...repo.files, ...files }).filter(([path]) => !drop.includes(path))),
});

describe.each(analyzers.map((a) => [a.id, a] as const))("%s, as every analyzer", (_, analyzer) => {
  it("gives checks that add up to its weight, and reasons for all of them", async () => {
    for (const repo of [wellKept, middling, neglected]) {
      const { checks, findings } = await analyze(analyzer, repo);
      expect(checks.reduce((sum, c) => sum + c.max, 0)).toBe(analyzer.weight);
      expect(new Set(checks.map((c) => c.id)).size).toBe(checks.length);
      for (const check of checks) {
        expect(check.explanation).not.toBe("");
        expect(check.earned).toBeLessThanOrEqual(check.max);
        if (check.status === "unavailable" || check.status === "not_applicable") expect(check.earned).toBe(0);
      }
      for (const finding of findings) for (const text of [finding.description, finding.why, finding.fix]) expect(text).not.toBe("");
    }
  });
  it("finds nothing wrong with the well-kept repository", async () => {
    const { findings } = await analyze(analyzer, wellKept);
    expect(findings.filter((f) => f.id !== "outdated")).toEqual([]);
  });
});

describe("documentation", () => {
  it("tells install commands from usage", async () => {
    const { status } = await analyze(documentationAnalyzer, middling);
    expect(status).toMatchObject({ readme: "pass", install: "partial", usage: "fail", contributing: "fail" });
  });
  it("reports a missing README as critical", async () => {
    const { finding, status } = await analyze(documentationAnalyzer, neglected);
    expect(finding("readme")?.severity).toBe("critical");
    expect(status).toMatchObject({ install: "fail", usage: "fail" });
  });
  it("marks what it could not read as unavailable, not as missing", async () => {
    const { status, findings } = await analyze(documentationAnalyzer, wellKept, (url) => (url.endsWith("README.md") ? { status: 500, body: "" } : undefined));
    expect(status).toMatchObject({ readme: "pass", install: "unavailable", usage: "unavailable" });
    expect(findings).toEqual([]);
  });
  it("counts files of the account's shared .github repository", async () => {
    const shared: FixtureRepo = { ...neglected, name: ".github", archived: false, files: { "CONTRIBUTING.md": "x" } };
    const { check } = await analyze(documentationAnalyzer, neglected, undefined, [shared]);
    expect(check("contributing")).toMatchObject({ status: "pass", explanation: expect.stringContaining("Inherited") });
  });
  it("does not call a file missing when the shared defaults could not be checked", async () => {
    const { status } = await analyze(documentationAnalyzer, neglected, (url) => (url.includes("/fixture-labs/.github") ? rateLimited : undefined));
    expect(status.contributing).toBe("unavailable");
    expect(status.readme).toBe("fail");
  });
  it("accepts release notes in place of a changelog", async () => {
    const { check } = await analyze(documentationAnalyzer, withFiles(wellKept, {}, ["CHANGELOG.md"]));
    expect(check("changelog")).toMatchObject({ status: "pass", explanation: expect.stringContaining("v2.1.0") });
  });
});

describe("licence", () => {
  it("recognises the text and compares it with the manifest", async () => {
    expect((await analyze(licenceAnalyzer, wellKept)).status).toEqual({ "licence-file": "pass", "licence-known": "pass", "licence-consistent": "pass" });
  });
  it("flags an unknown text without calling the project open source", async () => {
    const { status, finding, checks } = await analyze(licenceAnalyzer, middling);
    expect(status["licence-known"]).toBe("partial");
    expect(finding("licence-unknown")?.severity).toBe("warning");
    expect(JSON.stringify(checks)).not.toMatch(/is open source/i);
  });
  it("flags no licence as critical", async () => {
    expect((await analyze(licenceAnalyzer, neglected)).finding("licence-file")?.severity).toBe("critical");
  });
  it("flags licences outside the OSI list, and disagreement with the manifest", async () => {
    const { finding } = await analyze(licenceAnalyzer, withFiles(wellKept, { LICENSE: "Business Source License 1.1\nParameters" }));
    expect(finding("licence-restricted")).toBeDefined();
    expect(finding("licence-conflict")).toBeDefined();
  });
  it("accepts dual licences", async () => {
    const files = { "LICENSE-MIT": wellKept.files.LICENSE ?? "", "LICENSE-APACHE": "Apache License\nVersion 2.0, January 2004", "package.json": '{"license":"(MIT OR Apache-2.0)"}' };
    expect((await analyze(licenceAnalyzer, withFiles(wellKept, files, ["LICENSE"]))).findings).toEqual([]);
  });
  it.each([
    ["                                 Apache License\n                           Version 2.0, January 2004", "Apache-2.0"],
    ["GNU GENERAL PUBLIC LICENSE\n Version 3, 29 June 2007", "GPL-3.0"],
    ["GNU AFFERO GENERAL PUBLIC LICENSE\nVersion 3 ... GNU General Public License", "AGPL-3.0"],
    ["GNU LESSER GENERAL PUBLIC LICENSE\nVersion 3", "LGPL-3.0"],
    ["Redistribution and use in source and binary forms ... Neither the name of", "BSD-3-Clause"],
    ["Redistribution and use in source and binary forms, with or without", "BSD-2-Clause"],
    ["Mozilla Public License Version 2.0", "MPL-2.0"],
    ["Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that", "ISC"],
    ['"Commons Clause" License Condition v1.0 ... Apache License, Version 2.0', "Commons-Clause"],
    ["All rights reserved.", null],
    ["", null],
  ])("identifies text %#", (text, id) => expect(identifyLicence(text)).toBe(id));
});

describe("testing", () => {
  it("follows scripts from CI to the test command", async () => {
    const { status, check } = await analyze(testingAnalyzer, wellKept);
    expect(status).toEqual({ tests: "pass", framework: "pass", "ci-tests": "pass" });
    expect(check("tests")?.explanation).toContain("cannot say whether they pass");
  });
  it("notices CI that does not test", async () => {
    const { status, finding } = await analyze(testingAnalyzer, middling);
    expect(status["ci-tests"]).toBe("partial");
    expect(finding("ci-tests")).toBeDefined();
  });
  it("reports code without tests as critical", async () => {
    expect((await analyze(testingAnalyzer, neglected)).finding("tests")?.severity).toBe("critical");
  });
  it("asks nothing of a repository without code", async () => {
    const { status, findings } = await analyze(testingAnalyzer, { ...neglected, files: { "README.md": "# List" } });
    expect(new Set(Object.values(status))).toEqual(new Set(["not_applicable"]));
    expect(findings).toEqual([]);
  });
  it("does not call tests missing when the file list was cut short", async () => {
    const { status, findings } = await analyze(testingAnalyzer, { ...neglected, truncateAfter: 1 });
    expect(status.tests).toBe("unavailable");
    expect(findings).toEqual([]);
  });
  it("gives few tests in a large project only part of the points", async () => {
    const files = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`src/m${i}.py`, ""]));
    expect((await analyze(testingAnalyzer, withFiles(neglected, { ...files, "tests/test_a.py": "" }))).check("tests")).toMatchObject({ status: "partial", earned: 5 });
  });
  it.each([
    "npm test", "npm run test:unit", "npm t", "yarn test", "pnpm -r test", "npx vitest run", "pytest -q", "python -m pytest", "cd api && go test ./...", "cargo test --all", "cargo nextest run",
    "./gradlew check", "mvn -B verify", "bundle exec rspec", "tox", "make test", "dotnet test", "node --test", "./scripts/run-tests.sh", "deno test", "uv run pytest",
  ])("recognises %j", (command) => expect(runsTests(command)).toBe(true));
  it.each(["npm ci", "npm run build", "echo latest", "npm publish", "pip install pytest-cov", "cargo build", "# npm test", "go build ./...", "npm run contest"])("does not mistake %j for tests", (command) => expect(runsTests(command)).toBe(false));
  it("survives scripts that call each other", () => {
    expect(runsTests("npm run a", { a: "npm run b", b: "npm run a" })).toBe(false);
    expect(runsTests("npm test", { test: 'echo "Error: no test specified" && exit 1' })).toBe(false);
  });
  it("reads other CI services and names reusable workflows", () => {
    expect(readCi(".travis.yml", "script:\n  - npm test", {}).runsTests).toBe(true);
    expect(readCi(".github/workflows/a.yml", "jobs:\n  x:\n    uses: o/r/.github/workflows/t.yml@v1", {})).toEqual({ runsTests: false, delegates: true });
    expect(() => readCi(".github/workflows/a.yml", "a: [", {})).toThrow();
  });
});

describe("dependencies", () => {
  it("separates versions in use from ranges that only allow a flaw", async () => {
    const { finding, check } = await analyze(dependencyAnalyzer, middling);
    expect(finding("advisory-npm-photo-dates-1.4.0")?.severity).toBe("critical");
    expect(finding("advisory-ranges")).toMatchObject({ severity: "recommendation", description: expect.stringContaining("old-args") });
    expect(check("vulnerabilities")).toMatchObject({ status: "fail", earned: 0 });
    expect(check("lockfile")?.status).toBe("fail");
  });
  it("never reports a clean result when the sources are down", async () => {
    const { status, findings } = await analyze(dependencyAnalyzer, middling, (url) => (url.includes("registry.npmjs.org") ? { status: 500, body: "" } : undefined));
    expect(status).toMatchObject({ outdated: "unavailable", vulnerabilities: "unavailable" });
    expect(findings.map((f) => f.id)).toEqual(["lockfile"]);
  });
  it("counts a package once when several workspace members use the same version", async () => {
    const files = { "packages/a/package.json": '{"devDependencies":{"typescript":">=5"}}', "packages/b/package.json": '{"devDependencies":{"typescript":"*"}}' };
    const { finding } = await analyze(dependencyAnalyzer, withFiles(wellKept, files));
    expect(finding("outdated")?.title).toContain("1 dependency");
  });
  it("looks Python packages up in OSV", async () => {
    const { finding } = await analyze(dependencyAnalyzer, neglected);
    expect(finding("advisory-PyPI-requests-2.1.0")).toMatchObject({ severity: "warning" });
  });
  it("says so when it cannot read an ecosystem or a file", async () => {
    const ruby = await analyze(dependencyAnalyzer, { ...neglected, files: { Gemfile: "gem 'rails'" } });
    expect(new Set(Object.values(ruby.status))).toEqual(new Set(["unavailable"]));
    const broken = await analyze(dependencyAnalyzer, { ...neglected, files: { "package.json": "{" } });
    expect(broken.finding("manifest-package.json")).toBeDefined();
    expect(broken.status.vulnerabilities).toBe("unavailable");
    const none = await analyze(dependencyAnalyzer, { ...neglected, files: { "main.py": "" } });
    expect(none.status.vulnerabilities).toBe("not_applicable");
  });
});

describe("GitHub configuration", () => {
  it("finds every file in the well-kept repository", async () => {
    expect(Object.values((await analyze(githubConfigAnalyzer, wellKept)).status).every((s) => s === "pass")).toBe(true);
  });
  it("does not take the template chooser for a template", async () => {
    const { status } = await analyze(githubConfigAnalyzer, withFiles(wellKept, {}, [".github/ISSUE_TEMPLATE/bug.yml"]));
    expect(status["issue-templates"]).toBe("fail");
  });
  it("accepts Renovate and other CI services", async () => {
    const { status } = await analyze(githubConfigAnalyzer, withFiles(neglected, { "renovate.json": "{}", ".travis.yml": "script: x" }));
    expect(status).toMatchObject({ "dependency-updates": "pass", workflows: "pass" });
  });
});

describe("maintenance", () => {
  it("reports an archived repository as critical", async () => {
    const { finding, status } = await analyze(maintenanceAnalyzer, neglected);
    expect(finding("archived")?.severity).toBe("critical");
    expect(status).toMatchObject({ "last-commit": "fail", activity: "fail", releases: "fail" });
  });
  it("does not count bots as people", async () => {
    const { check } = await analyze(maintenanceAnalyzer, { ...wellKept, commits: { people: 0, bots: 40 } });
    expect(check("activity")).toMatchObject({ status: "partial", earned: 1 });
  });
  it("separates issues from pull requests", async () => {
    expect((await analyze(maintenanceAnalyzer, wellKept)).check("open-work")?.explanation).toContain("11 open issues and 3 open pull requests");
  });
  it("marks unreachable sources as unavailable", async () => {
    const { status, findings } = await analyze(maintenanceAnalyzer, middling, (url) => (/\/(releases|rules|pulls|commits\?)/.test(url) ? rateLimited : undefined));
    expect(status).toMatchObject({ releases: "unavailable", activity: "unavailable", "branch-protection": "unavailable", "open-work": "unavailable" });
    expect(findings).toEqual([]);
  });
});
