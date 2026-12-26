import { ScanError } from "@/lib/errors";

/**
 * The only place RepoPilot talks to the network from. Every host is listed
 * here, so nothing found in a repository can make the server call elsewhere.
 */
const ALLOWED_HOSTS = new Set([
  "api.github.com",
  "raw.githubusercontent.com",
  "registry.npmjs.org",
  "pypi.org",
  "crates.io",
  "proxy.golang.org",
  "api.osv.dev",
]);

const MAX_REDIRECTS = 2;
const RETRY_STATUS = new Set([502, 503, 504]);

export interface SafeFetchOptions {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxBytes?: number;
  signal?: AbortSignal;
}

export interface SafeResponse {
  status: number;
  headers: Headers;
  text: string;
}

export type SafeFetch = (url: string, options?: SafeFetchOptions) => Promise<SafeResponse>;

export function assertAllowedUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.port !== "" || url.username || url.password || !ALLOWED_HOSTS.has(url.hostname)) {
    throw new ScanError("INTERNAL", "RepoPilot refused to contact an address that is not on its allowlist.");
  }
  return url;
}

/**
 * Tests may point every request at a local stub. Only loopback addresses are
 * accepted, so a wrong value can never send traffic to another machine.
 */
function testStubTarget(url: URL): string | null {
  const stub = process.env.REPOPILOT_TEST_UPSTREAM;
  if (!stub) return null;
  const base = new URL(stub);
  if (base.hostname !== "127.0.0.1") throw new Error("REPOPILOT_TEST_UPSTREAM must be on 127.0.0.1");
  return `${base.origin}/${url.hostname}${url.pathname}${url.search}`;
}

async function readLimited(response: Response, maxBytes: number): Promise<string> {
  const tooLarge = () => new ScanError("TOO_LARGE", "A response was larger than RepoPilot is willing to read.");
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) {
    await response.body?.cancel();
    throw tooLarge();
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function attempt(start: URL, options: SafeFetchOptions): Promise<SafeResponse> {
  const { method = "GET", headers = {}, body, timeoutMs = 10_000, maxBytes = 2_000_000, signal } = options;
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let url = start;
  try {
    for (let hop = 0; ; hop++) {
      const response = await fetch(testStubTarget(url) ?? url, {
        method,
        headers: { "user-agent": "RepoPilot", ...headers },
        body,
        redirect: "manual",
        cache: "no-store",
        signal: combined,
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        const next = assertAllowedUrl(new URL(location, url).toString());
        // Same host only: headers such as the token must not travel elsewhere.
        if (next.hostname !== start.hostname || hop >= MAX_REDIRECTS) {
          throw new ScanError("UPSTREAM", "The server answered with a redirect RepoPilot does not follow.");
        }
        url = next;
        continue;
      }
      return { status: response.status, headers: response.headers, text: await readLimited(response, maxBytes) };
    }
  } catch (error) {
    if (error instanceof ScanError) throw error;
    if (signal?.aborted) throw error;
    if (timeout.aborted) {
      throw new ScanError("TIMEOUT", `${start.hostname} did not answer within ${Math.round(timeoutMs / 1000)} seconds.`);
    }
    throw new ScanError("NETWORK", `RepoPilot could not reach ${start.hostname}.`);
  }
}

/** Fetches from an allowlisted host with a time limit, a size limit and one retry for passing faults. */
export const safeFetch: SafeFetch = async (raw, options = {}) => {
  const url = assertAllowedUrl(raw);
  let failure: unknown;
  for (let round = 0; round < 2; round++) {
    if (round > 0) await new Promise((resolve) => setTimeout(resolve, 300));
    options.signal?.throwIfAborted();
    try {
      const response = await attempt(url, options);
      if (round === 0 && RETRY_STATUS.has(response.status)) continue;
      return response;
    } catch (error) {
      failure = error;
      if (!(error instanceof ScanError) || error.code !== "NETWORK") throw error;
    }
  }
  throw failure;
};
