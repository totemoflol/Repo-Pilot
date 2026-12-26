import type { SafeFetch } from "@/lib/net/safe-fetch";
import { fakeUpstream, type FakeResponse } from "./fake-upstream";
import { fixtures, type FixtureRepo } from "./repositories";

/** A SafeFetch over the fixtures. `override` can answer single requests differently. */
export function fakeFetch(repos: readonly FixtureRepo[] = fixtures, override?: (url: string) => FakeResponse | undefined) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch: SafeFetch = async (url, options = {}) => {
    options.signal?.throwIfAborted();
    calls.push({ url, headers: options.headers ?? {} });
    const { status, body, headers } = override?.(url) ?? fakeUpstream(url, options.body, repos);
    return { status, text: body, headers: new Headers(headers) };
  };
  return { fetch, calls };
}
