import type { z } from "zod";
import { ScanError } from "@/lib/errors";
import { safeFetch, type SafeFetch, type SafeResponse } from "@/lib/net/safe-fetch";
import { encodePath } from "./url";

const API = "https://api.github.com";

export interface GitHubClientOptions {
  /** Server-side token. Used for api.github.com only. */
  token?: string;
  signal?: AbortSignal;
  fetch?: SafeFetch;
}

export interface ApiResult<T> {
  data: T;
  /** Page count from the Link header; 1 when there is no further page. */
  lastPage: number;
}

export class GitHubClient {
  private readonly fetch: SafeFetch;
  requests = 0;

  constructor(private readonly options: GitHubClientOptions = {}) {
    this.fetch = options.fetch ?? safeFetch;
  }

  /** GETs an API path that is built from validated parts and checks the answer's shape. */
  async get<S extends z.ZodType>(path: string, schema: S, limits: { maxBytes?: number; timeoutMs?: number } = {}): Promise<ApiResult<z.output<S>>> {
    this.requests++;
    const { token, signal } = this.options;
    const response = await this.fetch(`${API}${path}`, {
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      signal,
      ...limits,
    });
    if (response.status !== 200) throw apiError(response, Boolean(token));
    let json: unknown;
    try {
      json = JSON.parse(response.text);
    } catch {
      throw new ScanError("UPSTREAM", "GitHub sent an answer that could not be read.");
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ScanError("UPSTREAM", "GitHub sent an answer in an unexpected format.");
    return { data: parsed.data, lastPage: lastPage(response.headers.get("link")) };
  }

  /**
   * A file of a public repository at one commit. It comes from the raw file
   * host without the token, which costs no API requests.
   */
  async rawFile(owner: string, repo: string, sha: string, path: string, maxBytes: number): Promise<string> {
    const url = `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${encodePath(path)}`;
    const response = await this.fetch(url, { maxBytes, signal: this.options.signal });
    if (response.status !== 200) throw new ScanError("UPSTREAM", `GitHub answered ${response.status} for ${path}.`);
    return response.text;
  }
}

export function lastPage(link: string | null): number {
  const match = link?.match(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/);
  return match ? Number(match[1]) : 1;
}

function apiError(response: SafeResponse, hasToken: boolean): ScanError {
  const { status, headers, text } = response;
  const retryAfter = Number(headers.get("retry-after"));
  const limited =
    status === 429 ||
    (status === 403 && (headers.get("x-ratelimit-remaining") === "0" || retryAfter > 0 || /rate limit/i.test(text)));
  if (limited) {
    const reset = Number(headers.get("x-ratelimit-reset"));
    const at = retryAfter > 0 ? Date.now() + retryAfter * 1000 : reset > 0 ? reset * 1000 : undefined;
    return new ScanError(
      "RATE_LIMITED",
      hasToken
        ? "GitHub's request limit for this RepoPilot server is used up."
        : "GitHub's request limit for anonymous access (60 an hour) is used up. Whoever runs this server can raise it with a GITHUB_TOKEN.",
      at ? new Date(at).toISOString() : undefined,
    );
  }
  if (status === 401) return new ScanError("BAD_SERVER_TOKEN", "The GitHub token configured on this server was rejected.");
  if (status === 403) return new ScanError("FORBIDDEN", "GitHub refused access to this resource.");
  if (status === 404) return new ScanError("NOT_FOUND", "GitHub has no such public resource.");
  if (status === 409) return new ScanError("EMPTY_REPOSITORY", "This repository has no commits yet.");
  if (status === 451) return new ScanError("UNAVAILABLE_FOR_LEGAL_REASONS", "GitHub has blocked this repository for legal reasons.");
  return new ScanError("UPSTREAM", `GitHub answered with status ${status}.`);
}
