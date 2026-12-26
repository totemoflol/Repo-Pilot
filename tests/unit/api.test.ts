import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readLines } from "@/lib/client/scan-stream";
import { RateLimiter } from "@/lib/scan/rate-limiter";
import { ReportCache } from "@/lib/scan/report-cache";
import type { Report } from "@/lib/report/schema";
import { fakeUpstream, rateLimited } from "../fixtures/fake-upstream";
import { fixtures } from "../fixtures/repositories";

vi.mock("server-only", () => ({}));

const TOKEN = "ghp_never_show_this";
const upstream = vi.fn(async (url: string | URL, init?: RequestInit) => {
  const { status, body, headers } = fakeUpstream(String(url), init?.body as string | undefined, fixtures, new Date());
  return new Response(body, { status, headers });
});

let POST: (request: Request) => Promise<Response>;
beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("GITHUB_TOKEN", TOKEN);
  vi.stubGlobal("fetch", upstream);
  upstream.mockClear();
  ({ POST } = await import("@/app/api/scan/route"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/scan", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const events = async (response: Response) => (await response.text()).trim().split("\n").map((line) => JSON.parse(line));

describe("POST /api/scan", () => {
  it("streams the stages and the report, and never the token", async () => {
    const response = await post({ url: "https://github.com/fixture-labs/tidy-parser" });
    expect(response.headers.get("content-type")).toContain("ndjson");
    const text = await response.text();
    expect(text).not.toContain(TOKEN);
    expect(JSON.parse(text.trim().split("\n").at(-1) ?? "")).toMatchObject({ type: "report", cached: false });
  });

  it("answers from the cache, unless a fresh scan is asked for", async () => {
    await (await post({ owner: "fixture-labs", repo: "tidy-parser" })).text();
    const before = upstream.mock.calls.length;
    expect(await events(await post({ owner: "Fixture-Labs", repo: "Tidy-Parser" }))).toMatchObject([{ type: "report", cached: true }]);
    expect(upstream.mock.calls).toHaveLength(before);
    await (await post({ owner: "fixture-labs", repo: "tidy-parser", fresh: true })).text();
    expect(upstream.mock.calls.length).toBeGreaterThan(before);
  });

  it("refuses bad input before any request", async () => {
    const bad = [{ url: "http://169.254.169.254/latest" }, { url: "https://evil.test/a/b" }, { owner: "a/../b", repo: "c" }, { url: "a/b", extra: 1 }, {}, "nonsense", [], { url: "x".repeat(5000) }];
    for (const body of bad) expect((await post(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    expect((await post({ url: "a/b" }, { "content-type": "text/plain" })).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("reports missing and private repositories alike, and GitHub's limit", async () => {
    for (const repo of ["secret-plans", "does-not-exist"]) {
      expect((await events(await post({ owner: "fixture-labs", repo }))).at(-1)).toMatchObject({ type: "error", code: "NOT_FOUND" });
    }
    upstream.mockResolvedValueOnce(new Response(rateLimited.body, { status: 403, headers: rateLimited.headers }));
    expect((await events(await post({ owner: "fixture-labs", repo: "weekend-tool" }))).at(-1)).toMatchObject({ code: "RATE_LIMITED", retryAt: expect.any(String) });
  });

  it("limits scans per client", async () => {
    vi.stubEnv("SCAN_RATE_LIMIT_PER_MINUTE", "2");
    const from = (ip: string) => post({ owner: "fixture-labs", repo: "nope" }, { "x-forwarded-for": ip });
    for (let i = 0; i < 2; i++) await (await from("192.0.2.1")).text();
    const refused = await from("192.0.2.1");
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ code: "TOO_MANY_SCANS", retryAt: expect.any(String) });
    expect((await from("192.0.2.2")).status).toBe(200);
  });
});

describe("small parts", () => {
  it("cache forgets after its time and drops the oldest", () => {
    const cache = new ReportCache(2);
    const report = {} as Report;
    const target = (repo: string) => ({ owner: "o", repo });
    cache.set(target("a"), report, 100, 0);
    expect(cache.get(target("A"), 50)).toBe(report);
    expect(cache.get({ ...target("a"), ref: "dev" }, 50)).toBeNull();
    expect(cache.get(target("a"), 100)).toBeNull();
    for (const repo of ["a", "b", "c"]) cache.set(target(repo), report, 100, 0);
    expect(cache.get(target("a"), 1)).toBeNull();
    expect(cache.get(target("c"), 1)).toBe(report);
  });

  it("limiter lets clients back in", () => {
    const limiter = new RateLimiter(100);
    expect([limiter.take("a", 1, 0), limiter.take("a", 1, 50), limiter.take("a", 1, 101)]).toEqual([null, 100, null]);
  });

  it("joins lines that arrive in pieces, also inside a character", async () => {
    const bytes = new TextEncoder().encode('{"a":"é"}\n{"b":1}\n{"c":2}');
    const stream = new ReadableStream<Uint8Array>({ start(c) { for (const byte of bytes) c.enqueue(new Uint8Array([byte])); c.close(); } });
    expect(await Array.fromAsync(readLines(stream))).toEqual(['{"a":"é"}', '{"b":1}', '{"c":2}']);
  });
});
