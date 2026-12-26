import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import type { Ecosystem } from "./types";

type Json = Record<string, unknown>;
const record = (value: unknown): Json => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {});

export const normalizePython = (name: string) => name.toLowerCase().replace(/[-_.]+/g, "-");

/** Answers which exact version a lockfile fixes for a direct dependency. */
export type LockLookup = (name: string, spec: string) => string | null;
const none: LockLookup = () => null;

/** `manifest` tells workspaces apart. Formats that cannot be read give no versions. Throws on malformed input. */
export function parseLockfile(path: string, text: string, manifest: string): LockLookup {
  const file = path.split("/").pop() ?? "";
  const lockFolder = path.split("/").slice(0, -1).join("/");
  const manifestFolder = manifest.split("/").slice(0, -1).join("/");
  const member = manifestFolder === lockFolder ? "" : manifestFolder.slice(lockFolder ? lockFolder.length + 1 : 0);

  if (file === "package-lock.json" || file === "npm-shrinkwrap.json") {
    const lock = record(JSON.parse(text));
    const packages = record(lock.packages);
    const legacy = record(lock.dependencies);
    return (name) => {
      const entry = (member && packages[`${member}/node_modules/${name}`]) || packages[`node_modules/${name}`] || legacy[name];
      return version(record(entry).version);
    };
  }

  if (file === "pnpm-lock.yaml") {
    const lock = record(parseYaml(text));
    const importer = record(record(lock.importers)[member || "."] ?? (member ? {} : lock));
    return (name) => {
      for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
        const entry = record(importer[field])[name];
        const found = typeof entry === "string" ? entry : record(entry).version;
        // "18.2.0(react@18.2.0)" and the older "18.2.0_react@18.2.0" name peers after the version.
        if (typeof found === "string") return version(found.split(/[(_]/)[0]);
      }
      return null;
    };
  }

  if (file === "yarn.lock") {
    const versions = new Map<string, string>();
    let keys: string[] = [];
    for (const line of text.split("\n")) {
      if (/^\S.*:\s*$/.test(line) && !line.startsWith("#")) {
        keys = line.trim().slice(0, -1).replaceAll('"', "").split(",").map((key) => key.trim().replace("@npm:", "@"));
      } else {
        const match = /^ {2}version:? "?([^"\s]+)"?/.exec(line);
        if (match?.[1]) for (const key of keys) versions.set(key, match[1]);
      }
    }
    return (name, spec) => version(versions.get(`${name}@${spec}`));
  }

  if (/^(?:uv|poetry|pdm|Cargo)\.lock$/.test(file)) {
    const packages = record(parseToml(text)).package;
    const cargo = file === "Cargo.lock";
    const versions = new Map<string, string[]>();
    for (const entry of Array.isArray(packages) ? packages.map(record) : []) {
      if (typeof entry.name !== "string" || typeof entry.version !== "string") continue;
      const key = cargo ? entry.name : normalizePython(entry.name);
      versions.set(key, [...(versions.get(key) ?? []), entry.version]);
    }
    return (name) => {
      const found = versions.get(cargo ? name : normalizePython(name)) ?? [];
      // Several versions of one package: which one is the direct one is not certain.
      return found.length === 1 ? version(found[0]) : null;
    };
  }
  return none;
}

const version = (value: unknown) => (typeof value === "string" && /^\d[\w.+!-]*$/.test(value) ? value : null);

/** Go lists exact versions in go.mod, and go.sum also holds unused ones, so it is not read. */
export const isReadableLockfile = (path: string | null, ecosystem: Ecosystem) =>
  path !== null && ecosystem !== "Go" && !/(?:bun\.lockb?|Pipfile\.lock)$/.test(path);
