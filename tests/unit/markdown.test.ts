import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import example from "@/data/example-report.json";
import { escapeMarkdown, markdownFileName, toMarkdown } from "@/lib/report/markdown";
import type { Report } from "@/lib/report/schema";
import { runScan } from "@/lib/scan/run-scan";
import { fakeFetch } from "../fixtures/fake-fetch";
import { FIXTURE_NOW, middling } from "../fixtures/repositories";

let report: Report;
beforeAll(async () => {
  report = await runScan({ owner: middling.owner, repo: middling.name }, { fetch: fakeFetch().fetch, now: FIXTURE_NOW });
});

describe("Markdown export", () => {
  it("holds the score, every finding and every check", () => {
    const text = toMarkdown(report);
    expect(text).toContain(`**Health score: ${report.score.overall} / 100**`);
    for (const finding of report.findings) expect(text).toContain(`### ${escapeMarkdown(finding.title)}`);
    for (const check of report.categories.flatMap((c) => c.checks)) expect(text).toContain(`| ${escapeMarkdown(check.label)} |`);
    expect(text.match(/\*\*Why it matters:\*\*/g)).toHaveLength(report.findings.length);
  });

  it("writes gaps as gaps", () => {
    const text = toMarkdown({ ...report, score: { overall: null, earned: 1, assessed: 2, explanation: "Too little" }, repository: { ...report.repository, openPulls: null } });
    expect(text).toContain("**Health score: not available**");
    expect(text).toContain("/ unavailable");
  });

  it("does not let repository text become markup", () => {
    const text = toMarkdown({ ...report, repository: { ...report.repository, description: "<img src=x> [click](https://evil.test) @everyone\n# Title | `x`" } });
    expect(text).not.toMatch(/(?<!\\)<img/);
    expect(text).not.toMatch(/(?<!\\)\[click/);
    expect(text).not.toContain("@everyone");
    expect(text).not.toMatch(/^# Title/m);
    expect(text).not.toContain("https://evil.test");
  });

  it("makes a safe file name", () => expect(markdownFileName(report)).toBe("repopilot-fixture-labs-weekend-tool.md"));

  it("matches the committed example (npm run example)", () => {
    expect(example).toEqual(JSON.parse(JSON.stringify(report)));
    expect(readFileSync("docs/example-report.md", "utf8").split("-->\n\n")[1]).toBe(toMarkdown(report));
  });
});
