import semver from "semver";
import { parse as parseToml } from "smol-toml";
import type { FileTree } from "@/lib/github/files";
import { FOREIGN_FOLDER, SAMPLE_FOLDER } from "@/lib/scan/key-files";
import { LIMITS } from "@/lib/scan/limits";
import type { Declaration, Ecosystem, ParsedManifest } from "./types";

type Json = Record<string, unknown>;
const record = (value: unknown): Json => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {});
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

const NAME: Record<Ecosystem, RegExp> = {
  npm: /^(?:@[a-z\d~-][\w.~-]*\/)?[a-z\d~-][\w.~-]*$/i,
  PyPI: /^[a-z\d](?:[\w.-]*[a-z\d])?$/i,
  "crates.io": /^[a-z][\w-]*$/i,
  Go: /^[a-z\d][\w.~-]*(?:\/[\w.~-]+)*$/i,
};
export const isPackageName = (ecosystem: Ecosystem, name: string) =>
  name.length <= 214 && NAME[ecosystem].test(name) && !name.split("/").includes("..");

const SUPPORTED: [RegExp, Ecosystem][] = [
  [/(?:^|\/)package\.json$/, "npm"],
  [/(?:^|\/)pyproject\.toml$/, "PyPI"],
  [/(?:^|\/)requirements(?:[-_.][\w-]+)?\.txt$/i, "PyPI"],
  [/(?:^|\/)Cargo\.toml$/, "crates.io"],
  [/(?:^|\/)go\.mod$/, "Go"],
];
const UNSUPPORTED = /^(?:Gemfile|composer\.json|pom\.xml|build\.gradle(?:\.kts)?|Package\.swift|pubspec\.yaml|mix\.exs|Pipfile|setup\.py|setup\.cfg|environment\.ya?ml|conanfile\.(?:txt|py)|vcpkg\.json|[^/]+\.csproj|deno\.jsonc?)$/;
const LOCKFILES: Record<Ecosystem, string[]> = {
  npm: ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"],
  PyPI: ["uv.lock", "poetry.lock", "pdm.lock", "Pipfile.lock"],
  "crates.io": ["Cargo.lock"],
  Go: ["go.sum"],
};

const depth = (path: string) => path.split("/").length;

export function findManifests(tree: FileTree) {
  const found: { path: string; ecosystem: Ecosystem; lockfile: string | null }[] = [];
  for (const { path } of tree.files) {
    if (depth(path) > 4 || FOREIGN_FOLDER.test(path) || SAMPLE_FOLDER.test(path)) continue;
    const ecosystem = SUPPORTED.find(([pattern]) => pattern.test(path))?.[1];
    if (ecosystem) found.push({ path, ecosystem, lockfile: findLockfile(tree, path, ecosystem) });
  }
  found.sort((a, b) => depth(a.path) - depth(b.path) || a.path.localeCompare(b.path));
  return {
    manifests: found.slice(0, LIMITS.manifests),
    omitted: Math.max(0, found.length - LIMITS.manifests),
    unsupported: tree.filter(UNSUPPORTED).map((file) => file.path),
  };
}

/** The nearest lockfile, looking from the manifest's folder up to the root. */
function findLockfile(tree: FileTree, manifest: string, ecosystem: Ecosystem): string | null {
  const folders = manifest.split("/").slice(0, -1);
  for (;;) {
    for (const name of LOCKFILES[ecosystem]) {
      const path = [...folders, name].join("/");
      if (tree.get(path)) return path;
    }
    if (folders.length === 0) return null;
    folders.pop();
  }
}

/** Reads a manifest as data. Nothing from the repository is ever run. Throws on malformed input. */
export function parseManifest(path: string, text: string): ParsedManifest {
  if (path.endsWith("package.json")) return parsePackageJson(text);
  if (path.endsWith("Cargo.toml")) return parseCargo(text);
  if (path.endsWith("go.mod")) return parseGoMod(text);
  if (path.endsWith("pyproject.toml")) return parsePyproject(text);
  return parseRequirements(path, text);
}

class Collector {
  readonly dependencies: Declaration[] = [];
  skipped = 0;
  constructor(private readonly ecosystem: Ecosystem) {}

  add(name: string, spec: string | null, dev: boolean) {
    if (spec === null || !isPackageName(this.ecosystem, name)) this.skipped++;
    else if (!this.dependencies.some((d) => d.name === name)) this.dependencies.push({ name, spec: spec.trim().slice(0, 100), dev });
  }

  done(extra: Partial<ParsedManifest> = {}): ParsedManifest {
    return { ecosystem: this.ecosystem, dependencies: this.dependencies, skipped: this.skipped, ...extra };
  }
}

function parsePackageJson(text: string): ParsedManifest {
  const json: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error("not an object");
  const manifest = record(json);
  const out = new Collector("npm");
  for (const [field, dev] of [["dependencies", false], ["optionalDependencies", false], ["devDependencies", true]] as const) {
    for (const [name, spec] of Object.entries(record(manifest[field]))) {
      out.add(name, typeof spec === "string" && semver.validRange(spec) !== null ? spec : null, dev);
    }
  }
  const licence = typeof manifest.license === "string" ? manifest.license : record(manifest.license).type;
  const scripts = Object.fromEntries(Object.entries(record(manifest.scripts)).filter((e): e is [string, string] => typeof e[1] === "string"));
  return out.done({ scripts, ...(typeof licence === "string" ? { licence } : {}) });
}

function parseCargo(text: string): ParsedManifest {
  const manifest = record(parseToml(text));
  const out = new Collector("crates.io");
  const read = (table: unknown, dev: boolean) => {
    for (const [key, value] of Object.entries(record(table))) {
      const entry = record(value);
      // Members that say `workspace = true` take the version listed in the workspace.
      if (entry.workspace === true) continue;
      const spec = typeof value === "string" ? value : entry.version;
      const local = entry.path !== undefined || entry.git !== undefined;
      out.add(typeof entry.package === "string" ? entry.package : key, typeof spec === "string" && !local ? spec : null, dev);
    }
  };
  read(manifest.dependencies, false);
  read(record(manifest.workspace).dependencies, false);
  read(manifest["build-dependencies"], true);
  read(manifest["dev-dependencies"], true);
  const licence = record(manifest.package).license;
  return out.done(typeof licence === "string" ? { licence } : {});
}

function parseGoMod(text: string): ParsedManifest {
  if (!/^\s*module\s/m.test(text)) throw new Error("no module line");
  const out = new Collector("Go");
  let block = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const opening = /^(\w+)\s*\($/.exec(line);
    if (opening) block = opening[1] ?? "";
    else if (line === ")") block = "";
    else if (block === "require" || line.startsWith("require ")) {
      const match = /^(?:require\s+)?(\S+)\s+(v\S+)(\s*\/\/\s*indirect)?/.exec(line);
      if (match?.[1] && match[2] && !match[3]) out.add(match[1], match[2], false);
    }
  }
  return out.done();
}

/** "name[extra]>=1.0,<2 ; marker" -> name and version part. Null for URLs. */
function parsePep508(line: string): { name: string; spec: string } | null {
  const match = /^([\w.-]+)\s*(?:\[[^\]]*\])?\s*\(?([^;@)]*)\)?\s*(@?)/.exec(line);
  if (!match?.[1] || match[3]) return null;
  return { name: match[1], spec: (match[2] ?? "").replace(/\s+/g, "") };
}

function parseRequirements(path: string, text: string): ParsedManifest {
  const out = new Collector("PyPI");
  const dev = /dev|test|lint|docs?/i.test(path.split("/").pop() ?? "");
  for (const raw of text.replace(/\\\r?\n/g, " ").split("\n")) {
    const line = raw.replace(/(^|\s)#.*$/, "").replace(/\s--\S.*$/, "").trim();
    if (!line) continue;
    if (/^-(?:e|-editable)\b|^[\w+.-]+:\/\/|^\.{0,2}\//.test(line)) out.skipped++;
    else if (!line.startsWith("-")) addPython(out, line, dev);
  }
  return out.done();
}

function addPython(out: Collector, line: string, dev: boolean) {
  const parsed = parsePep508(line);
  if (parsed) out.add(parsed.name, parsed.spec, dev);
  else out.skipped++;
}

function parsePyproject(text: string): ParsedManifest {
  const manifest = record(parseToml(text));
  const project = record(manifest.project);
  const poetry = record(record(manifest.tool).poetry);
  const out = new Collector("PyPI");
  for (const line of strings(project.dependencies)) addPython(out, line, false);
  for (const group of Object.values(record(project["optional-dependencies"]))) for (const line of strings(group)) addPython(out, line, true);
  for (const group of Object.values(record(manifest["dependency-groups"]))) for (const line of strings(group)) addPython(out, line, true);
  const readPoetry = (table: unknown, dev: boolean) => {
    for (const [name, value] of Object.entries(record(table))) {
      if (name === "python") continue;
      const spec = typeof value === "string" ? value : record(value).version;
      out.add(name, typeof spec === "string" ? spec.replace(/\s+/g, "") : null, dev);
    }
  };
  readPoetry(poetry.dependencies, false);
  readPoetry(poetry["dev-dependencies"], true);
  for (const group of Object.values(record(poetry.group))) readPoetry(record(group).dependencies, true);
  const licence = typeof project.license === "string" ? project.license : (record(project.license).text ?? poetry.license);
  // The older "text" form often holds the whole licence. Only a short value is an identifier.
  return out.done(typeof licence === "string" && licence.length < 80 ? { licence } : {});
}
