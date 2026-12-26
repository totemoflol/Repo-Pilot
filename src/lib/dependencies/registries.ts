import semver from "semver";
import { z } from "zod";
import { ScanError } from "@/lib/errors";
import type { SafeFetch } from "@/lib/net/safe-fetch";
import type { Advisory, Ecosystem } from "./types";

type Options = { fetch: SafeFetch; signal?: AbortSignal };

async function getJson<S extends z.ZodType>(url: string, schema: S, { fetch, signal }: Options, body?: unknown): Promise<z.output<S>> {
  const host = new URL(url).hostname;
  const response = await fetch(url, {
    signal,
    maxBytes: 12_000_000,
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
  });
  if (response.status === 404) throw new ScanError("NOT_FOUND", `${host} does not know this package.`);
  if (response.status !== 200) throw new ScanError("UPSTREAM", `${host} answered with status ${response.status}.`);
  let json: unknown;
  try {
    json = JSON.parse(response.text);
  } catch {
    throw new ScanError("UPSTREAM", `${host} sent an answer that could not be read.`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ScanError("UPSTREAM", `${host} sent an answer in an unexpected format.`);
  return parsed.data;
}

/** Newest stable release according to the ecosystem's own registry. */
export async function fetchLatestVersion(ecosystem: Ecosystem, name: string, options: Options): Promise<string> {
  switch (ecosystem) {
    case "npm": {
      const url = `https://registry.npmjs.org/${encodeURIComponent(name)}/latest`;
      return (await getJson(url, z.object({ version: z.string() }), options)).version;
    }
    case "PyPI": {
      const url = `https://pypi.org/pypi/${encodeURIComponent(name.toLowerCase().replace(/[-_.]+/g, "-"))}/json`;
      return (await getJson(url, z.object({ info: z.object({ version: z.string() }) }), options)).info.version;
    }
    case "crates.io": {
      const url = `https://crates.io/api/v1/crates/${encodeURIComponent(name)}`;
      const { crate } = await getJson(url, z.object({ crate: z.object({ max_stable_version: z.string().nullable() }) }), options);
      if (!crate.max_stable_version) throw new ScanError("NOT_FOUND", "This crate has no stable release.");
      return crate.max_stable_version;
    }
    case "Go": {
      // The module proxy wants capitals written as "!" and the small letter.
      const path = name.replace(/[A-Z]/g, (letter) => `!${letter.toLowerCase()}`);
      return (await getJson(`https://proxy.golang.org/${path}/@latest`, z.object({ Version: z.string() }), options)).Version;
    }
  }
}

export interface AdvisoryQuery {
  name: string;
  version: string;
}

export const queryKey = ({ name, version }: AdvisoryQuery) => `${name}@${version}`;

/**
 * Known advisories per name@version. npm packages are looked up in the GitHub
 * Advisory Database through npm's audit endpoint, everything else in OSV.dev.
 */
export function fetchAdvisories(ecosystem: Ecosystem, queries: AdvisoryQuery[], options: Options): Promise<Map<string, Advisory[]>> {
  return ecosystem === "npm" ? npmAdvisories(queries, options) : osvAdvisories(ecosystem, queries, options);
}

const severityOf = (value: string | undefined): Advisory["severity"] => {
  const text = value?.toLowerCase() ?? "";
  if (text === "medium") return "moderate";
  return text === "critical" || text === "high" || text === "moderate" || text === "low" ? text : "unknown";
};

const npmSchema = z.record(
  z.string(),
  z.array(z.object({ url: z.string(), title: z.string(), severity: z.string(), vulnerable_versions: z.string() })),
);

async function npmAdvisories(queries: AdvisoryQuery[], options: Options) {
  const body: Record<string, string[]> = {};
  for (const { name, version } of queries) (body[name] ??= []).push(version);
  const answer = await getJson("https://registry.npmjs.org/-/npm/v1/security/advisories/bulk", npmSchema, options, body);
  return new Map(
    queries.map((query) => [
      queryKey(query),
      (answer[query.name] ?? [])
        .filter((advisory) => semver.satisfies(query.version, advisory.vulnerable_versions, { includePrerelease: true }))
        .map((advisory): Advisory => {
          const id = /GHSA(?:-[a-z\d]{4}){3}/.exec(advisory.url)?.[0] ?? "npm advisory";
          const url = id === "npm advisory" ? "https://github.com/advisories" : `https://github.com/advisories/${id}`;
          return { id, title: advisory.title, severity: severityOf(advisory.severity), url };
        }),
    ]),
  );
}

const osvBatchSchema = z.object({
  results: z.array(z.object({ vulns: z.array(z.object({ id: z.string().regex(/^[\w.:-]+$/) })).optional() }).nullable()),
});
const osvDetailSchema = z.object({
  id: z.string(),
  summary: z.string().optional(),
  aliases: z.array(z.string()).optional(),
  database_specific: z.object({ severity: z.string().optional() }).loose().optional(),
});
const MAX_OSV_DETAILS = 30;

async function osvAdvisories(ecosystem: Ecosystem, queries: AdvisoryQuery[], options: Options) {
  const batch = await getJson("https://api.osv.dev/v1/querybatch", osvBatchSchema, options, {
    queries: queries.map(({ name, version }) => ({ package: { name, ecosystem }, version: version.replace(/^v/, "") })),
  });
  if (batch.results.length !== queries.length) throw new ScanError("UPSTREAM", "api.osv.dev sent an incomplete answer.");
  // GitHub's records carry a severity, so they come first when one flaw has several records.
  const idsOf = (index: number) =>
    (batch.results[index]?.vulns ?? []).map((v) => v.id).sort((a, b) => Number(b.startsWith("GHSA")) - Number(a.startsWith("GHSA")));

  const ids = [...new Set(queries.flatMap((_, index) => idsOf(index)))].slice(0, MAX_OSV_DETAILS);
  const details = new Map<string, z.infer<typeof osvDetailSchema>>();
  await Promise.all(
    ids.map(async (id) => {
      try {
        details.set(id, await getJson(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, osvDetailSchema, options));
      } catch (error) {
        // The match itself is certain. Only its title and severity stay unknown.
        if (!(error instanceof ScanError)) throw error;
      }
    }),
  );

  return new Map(
    queries.map((query, index) => {
      const seen = new Set<string>();
      const advisories: Advisory[] = [];
      for (const id of idsOf(index)) {
        const detail = details.get(id);
        const names = [id, ...(detail?.aliases ?? [])];
        if (names.some((name) => seen.has(name))) continue;
        for (const name of names) seen.add(name);
        advisories.push({
          id,
          title: detail?.summary ?? "No summary available",
          severity: severityOf(detail?.database_specific?.severity),
          url: `https://osv.dev/vulnerability/${id}`,
        });
      }
      return [queryKey(query), advisories];
    }),
  );
}
