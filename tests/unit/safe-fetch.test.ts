import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAllowedUrl, safeFetch } from "@/lib/net/safe-fetch";

const answer = (...responses: (Response | Error | (() => Promise<Response>))[]) => {
  const mock = vi.fn<typeof fetch>(async () => {
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return typeof next === "function" ? next() : (next as Response);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
};
afterEach(() => vi.unstubAllGlobals());

const API = "https://api.github.com/repos/o/r";

describe("safeFetch", () => {
  it.each(["http://api.github.com/x", "https://evil.test/x", "https://api.github.com.evil.test/x", "https://127.0.0.1/x", "https://api.github.com:444/x", "https://a:b@api.github.com/x"])(
    "refuses %s without a request",
    async (url) => {
      const fetch = answer();
      expect(() => assertAllowedUrl(url)).toThrow();
      await expect(safeFetch(url)).rejects.toMatchObject({ code: "INTERNAL" });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("follows a redirect on the same host, as for renamed repositories", async () => {
    const fetch = answer(new Response(null, { status: 301, headers: { location: "https://api.github.com/repositories/1" } }), new Response("ok"));
    await expect(safeFetch(API)).resolves.toMatchObject({ status: 200, text: "ok" });
    expect(String(fetch.mock.calls[1]?.[0])).toBe("https://api.github.com/repositories/1");
  });

  it.each(["https://evil.test/", "http://169.254.169.254/", "https://pypi.org/x"])("does not follow a redirect to %s", async (location) => {
    const fetch = answer(new Response(null, { status: 302, headers: { location } }));
    await expect(safeFetch(API, { headers: { authorization: "Bearer secret" } })).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("stops at the size limit, whether or not the size is announced", async () => {
    answer(new Response("x".repeat(50), { headers: { "content-length": "50" } }));
    await expect(safeFetch(API, { maxBytes: 10 })).rejects.toMatchObject({ code: "TOO_LARGE" });
    answer(new Response("x".repeat(50)));
    await expect(safeFetch(API, { maxBytes: 10 })).rejects.toMatchObject({ code: "TOO_LARGE" });
  });

  it("gives up after the time limit", async () => {
    vi.stubGlobal("fetch", (_url: URL, init: RequestInit) =>
      new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted")))));
    await expect(safeFetch(API, { timeoutMs: 20 })).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("tries once more after a passing fault, but only once", async () => {
    const recovering = answer(new Response("", { status: 503 }), new Response("ok"));
    await expect(safeFetch(API)).resolves.toMatchObject({ text: "ok" });
    expect(recovering).toHaveBeenCalledTimes(2);
    const broken = answer(new TypeError("fetch failed"), new TypeError("fetch failed"), new Response("late"));
    await expect(safeFetch(API)).rejects.toMatchObject({ code: "NETWORK" });
    expect(broken).toHaveBeenCalledTimes(2);
  });
});
