import type { FileReader, FileTree } from "@/lib/github/files";
import { attempt, type Fetched } from "@/lib/github/repository";
import { mapPool } from "@/lib/net/pool";
import type { SafeFetch } from "@/lib/net/safe-fetch";
import { LIMITS } from "@/lib/scan/limits";
import { isReadableLockfile, parseLockfile, type LockLookup } from "./lockfiles";
import { findManifests, parseManifest } from "./manifests";
import { fetchAdvisories, fetchLatestVersion, queryKey } from "./registries";
import type { Advisory, Dependency, DependencyData, Ecosystem, Manifest } from "./types";
import { exactVersion, lowestVersion } from "./versions";

export async function readManifests(tree: FileTree, reader: FileReader) {
  const { manifests, omitted, unsupported } = findManifests(tree);
  const read = await mapPool(manifests, LIMITS.parallelRequests, async (manifest): Promise<Manifest> => {
    const text = await reader.read(manifest.path);
    if (!text.ok) return { ...manifest, parsed: text };
    try {
      return { ...manifest, parsed: { ok: true, value: parseManifest(manifest.path, text.value) } };
    } catch {
      return { ...manifest, parsed: { ok: false, reason: `${manifest.path} could not be parsed.` } };
    }
  });
  return { manifests: read, omitted, unsupported };
}

async function lockLookup(manifest: Manifest, reader: FileReader): Promise<LockLookup> {
  const { lockfile, ecosystem, path } = manifest;
  if (!lockfile || !isReadableLockfile(lockfile, ecosystem)) return () => null;
  const text = await reader.read(lockfile, LIMITS.lockfileBytes);
  if (!text.ok) return () => null;
  try {
    return parseLockfile(lockfile, text.value, path);
  } catch {
    return () => null;
  }
}

/** Looks up the newest version and known advisories of the direct dependencies. */
export async function inspectDependencies(
  found: { manifests: Manifest[]; unsupported: string[] },
  reader: FileReader,
  options: { fetch: SafeFetch; signal?: AbortSignal },
): Promise<DependencyData> {
  let skipped = 0;
  const declared: Omit<Dependency, "latest" | "advisories">[] = [];
  for (const manifest of found.manifests) {
    if (!manifest.parsed.ok) continue;
    const { ecosystem, dependencies, skipped: local } = manifest.parsed.value;
    skipped += local;
    const locked = await lockLookup(manifest, reader);
    for (const dependency of dependencies) {
      const resolved = locked(dependency.name, dependency.spec) ?? exactVersion(ecosystem, dependency.spec);
      const checkedVersion = resolved ?? lowestVersion(ecosystem, dependency.spec);
      const known = declared.some(
        // Members of a workspace often list the same package. One version in use counts once.
        (d) => d.ecosystem === ecosystem && d.name === dependency.name && (resolved ? d.resolved === resolved : !d.resolved && d.spec === dependency.spec),
      );
      if (!known) declared.push({ ...dependency, ecosystem, manifest: manifest.path, resolved, checkedVersion });
    }
  }
  // What ships to users first, when there are more than one scan looks up.
  declared.sort((a, b) => Number(a.dev) - Number(b.dev));
  const selected = declared.slice(0, LIMITS.dependenciesChecked);

  const names = [...new Map(selected.map((d) => [`${d.ecosystem}:${d.name}`, d])).entries()];
  const ecosystems = [...new Set(selected.map((d) => d.ecosystem))];
  const [latest, advisories] = await Promise.all([
    mapPool(names, LIMITS.parallelRequests, async ([key, d]) =>
      [key, await attempt(() => fetchLatestVersion(d.ecosystem, d.name, options))] as const).then((entries) => new Map(entries)),
    Promise.all(
      ecosystems.map(async (ecosystem): Promise<[Ecosystem, Fetched<Map<string, Advisory[]>>]> => {
        const queries = new Map(
          selected.filter((d) => d.ecosystem === ecosystem).flatMap((d) => {
            if (!d.checkedVersion) return [];
            const query = { name: d.name, version: d.checkedVersion };
            return [[queryKey(query), query] as const];
          }),
        );
        if (queries.size === 0) return [ecosystem, { ok: true, value: new Map() }];
        return [ecosystem, await attempt(() => fetchAdvisories(ecosystem, [...queries.values()], options))];
      }),
    ).then((entries) => new Map(entries)),
  ]);

  return {
    manifests: found.manifests,
    unsupported: found.unsupported,
    skipped,
    notChecked: declared.length - selected.length,
    dependencies: selected.map((d): Dependency => {
      const known = advisories.get(d.ecosystem) ?? { ok: false, reason: "No advisory source was asked." };
      return {
        ...d,
        latest: latest.get(`${d.ecosystem}:${d.name}`) ?? { ok: false, reason: "No registry was asked." },
        advisories: !d.checkedVersion
          ? { ok: false, reason: "No version is declared, so there is nothing to look up." }
          : known.ok
            ? { ok: true, value: known.value.get(queryKey({ name: d.name, version: d.checkedVersion })) ?? [] }
            : known,
      };
    }),
  };
}
