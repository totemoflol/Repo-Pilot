import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzers } from "@/lib/analyzers";
import { reportSchema, type Category, type Check } from "@/lib/report/schema";
import type { ScanEvent } from "@/lib/scan/events";
import { STAGES } from "@/lib/scan/events";
import { runScan } from "@/lib/scan/run-scan";
import { scoreCategory, scoreReport } from "@/lib/scoring/score";
import { fakeFetch } from "../fixtures/fake-fetch";
import { rateLimited } from "../fixtures/fake-upstream";
import { FIXTURE_NOW, middling, neglected, wellKept, type FixtureRepo } from "../fixtures/repositories";

const scan = (repo: FixtureRepo, options: Parameters<typeof runScan>[1] = {}) =>
  runScan({ owner: repo.owner, repo: repo.name }, { fetch: fakeFetch().fetch, now: FIXTURE_NOW, ...options });
const check = (status: Check["status"], earned: number, max: number): Check => ({ id: status + max, label: "x", status, earned, max, explanation: "x", evidence: [] });
const category = (earned: number, assessed: number, weight: number) => ({ earned, assessed, weight }) as Category;

afterEach(() => vi.restoreAllMocks());

describe("score", () => {
  it("has weights that add up to 100", () => expect(analyzers.reduce((sum, a) => sum + a.weight, 0)).toBe(100));

  it("leaves unavailable and not applicable checks out", () => {
    const result = scoreCategory({ id: "testing", label: "Testing", weight: 20 }, {
      checks: [check("pass", 8, 8), check("fail", 0, 4), check("unavailable", 0, 5), check("not_applicable", 0, 3), check("info", 0, 0)], findings: [],
    });
    expect(result).toMatchObject({ earned: 8, assessed: 12, summary: "8 of 12 points. 8 more were not assessed" });
  });
  it("never lets a check earn more than it is worth", () => {
    expect(scoreCategory({ id: "testing", label: "Testing", weight: 5 }, { checks: [check("pass", 50, 5)], findings: [] }).earned).toBe(5);
  });
  it("is the share of assessed points", () => {
    expect(scoreReport([category(30, 40, 50), category(30, 40, 50)])).toMatchObject({ overall: 75, earned: 60, assessed: 80 });
    expect(scoreReport([category(100, 100, 100)]).overall).toBe(100);
    expect(scoreReport([category(0, 100, 100)]).overall).toBe(0);
  });
  it("gives no total when too little is known", () => {
    expect(scoreReport([category(40, 40, 100)])).toMatchObject({ overall: null, explanation: expect.stringContaining("Only 40 of 100") });
  });
});

describe("runScan", () => {
  it("ranks the fixtures by their quality", async () => {
    const [good, fair, poor] = await Promise.all([wellKept, middling, neglected].map((repo) => scan(repo)));
    expect(good?.score.overall).toBeGreaterThanOrEqual(90);
    expect(fair?.score.overall).toBeGreaterThan(poor?.score.overall ?? 100);
    expect(fair?.score.overall).toBeLessThan(60);
    expect(poor?.score.overall).toBeLessThan(20);
  });

  it("builds a valid report from the repository's data", async () => {
    const report = await scan(wellKept);
    expect(reportSchema.parse(report)).toEqual(report);
    expect(report.repository).toMatchObject({ licence: "MIT", openIssues: 11, openPulls: 3, ref: "main", archived: false });
    expect(report.languages).toEqual([{ name: "TypeScript", percent: 90 }, { name: "JavaScript", percent: 10 }]);
    expect(report.technologies.map((t) => t.name)).toEqual(expect.arrayContaining(["TypeScript", "Vitest", "GitHub Actions", "npm"]));
    expect(report.dependencies.find((d) => d.name === "typescript")).toMatchObject({ resolved: "5.9.2", latest: "6.0.0", state: "behind", dev: true });
  });

  it("reports every stage in order, once started and once finished", async () => {
    const events: ScanEvent[] = [];
    await scan(wellKept, { onEvent: (event) => events.push(event) });
    expect(events.map((e) => e.type === "stage" && `${e.id}:${e.status}`)).toEqual(STAGES.flatMap(({ id }) => [`${id}:running`, `${id}:done`]));
  });

  it("stops at the stage that fails", async () => {
    const events: ScanEvent[] = [];
    await expect(scan(wellKept, { onEvent: (e) => events.push(e), fetch: fakeFetch(undefined, () => rateLimited).fetch })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(events).toMatchObject([{ status: "running" }, { id: "repository", status: "failed", detail: expect.stringContaining("limit") }]);
  });

  it("finishes with gaps when a limit is hit later on", async () => {
    const events: ScanEvent[] = [];
    const { fetch } = fakeFetch(undefined, (url) => (/\/(commits\?|releases|pulls|languages)/.test(url) ? rateLimited : undefined));
    const report = await scan(wellKept, { fetch, onEvent: (e) => events.push(e) });
    expect(events).toContainEqual(expect.objectContaining({ id: "activity", status: "partial", detail: "4 sources could not be read" }));
    expect(report.repository.openPulls).toBeNull();
    expect(report.score.assessed).toBeLessThan(100);
  });

  it("keeps going when one analyzer breaks, and does not count it as passed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { ...analyzers[0]!, analyze: () => { throw new Error("bug"); } };
    const report = await scan(wellKept, { analyzers: [broken, ...analyzers.slice(1)] });
    expect(report.categories[0]).toMatchObject({ earned: 0, assessed: 0, summary: "Could not be assessed" });
    expect(report.categories).toHaveLength(6);
  });

  it("stops when the visitor leaves", async () => {
    const abort = new AbortController();
    const { fetch, calls } = fakeFetch();
    await expect(scan(wellKept, { fetch, signal: abort.signal, onEvent: (e) => { if (e.type === "stage" && e.id === "files") abort.abort(); } })).rejects.toThrow();
    expect(calls.length).toBeLessThan(5);
  });

  it("contacts nobody for an invalid target", async () => {
    const { fetch, calls } = fakeFetch();
    await expect(runScan({ owner: "../x", repo: "y" }, { fetch })).rejects.toMatchObject({ code: "INVALID_URL" });
    expect(calls).toHaveLength(0);
  });
});
