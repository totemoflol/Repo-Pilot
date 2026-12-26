import { describe, expect, it } from "vitest";
import { parseLockfile } from "@/lib/dependencies/lockfiles";
import { findManifests, isPackageName, parseManifest } from "@/lib/dependencies/manifests";
import { fetchAdvisories, fetchLatestVersion } from "@/lib/dependencies/registries";
import { compareToLatest, exactVersion, lowestVersion, pythonAllows } from "@/lib/dependencies/versions";
import { FileTree } from "@/lib/github/files";
import { fakeFetch } from "../fixtures/fake-fetch";

const names = (path: string, text: string) => parseManifest(path, text).dependencies.map((d) => `${d.name}|${d.spec}${d.dev ? "|dev" : ""}`);

describe("manifests", () => {
  it("reads package.json and skips what is not in a registry", () => {
    const text = JSON.stringify({
      license: "MIT",
      dependencies: { a: "^1.0.0", "@s/b": "2.0.0", local: "file:../x", git: "github:o/r", ws: "workspace:*", "../evil": "1.0.0" },
      devDependencies: { c: "~3.1.0" },
    });
    expect(names("package.json", text)).toEqual(["a|^1.0.0", "@s/b|2.0.0", "c|~3.1.0|dev"]);
    expect(parseManifest("package.json", text)).toMatchObject({ skipped: 4, licence: "MIT" });
    expect(() => parseManifest("package.json", "{ nope")).toThrow();
    expect(() => parseManifest("package.json", "[]")).toThrow();
  });

  it("reads requirements.txt", () => {
    const text = "Django>=4.2,<5 # web\nrequests[socks]==2.31.0 ; python_version > '3.8'\nflask\n-r base.txt\n-e .\ngit+https://x.test/y\nz @ https://x.test/z.whl\nhashed==1.0 \\\n  --hash=sha256:abc\n";
    expect(names("requirements.txt", text)).toEqual(["Django|>=4.2,<5", "requests|==2.31.0", "flask|", "hashed|==1.0"]);
    expect(names("requirements-dev.txt", "pytest")).toEqual(["pytest||dev"]);
  });

  it("reads pyproject.toml, standard and Poetry", () => {
    expect(names("pyproject.toml", '[project]\ndependencies = ["httpx>=0.27", "rich"]\n[project.optional-dependencies]\ntest = ["pytest~=8.0"]\n[dependency-groups]\nlint = ["ruff", {include-group = "x"}]')).toEqual([
      "httpx|>=0.27", "rich|", "pytest|~=8.0|dev", "ruff||dev",
    ]);
    expect(names("pyproject.toml", '[tool.poetry.dependencies]\npython = "^3.11"\nclick = "^8.1"\nown = {path = "../own"}\n[tool.poetry.group.dev.dependencies]\nblack = {version = "24.1.0"}')).toEqual(["click|^8.1", "black|24.1.0|dev"]);
  });

  it("reads Cargo.toml and go.mod", () => {
    expect(names("Cargo.toml", '[package]\nname="x"\n[dependencies]\nserde = { version = "1.0", features = ["derive"] }\nren = { package = "real-name", version = "2" }\nown = { path = "../own", version = "1" }\nshared = { workspace = true }\n[dev-dependencies]\nproptest = "1"')).toEqual([
      "serde|1.0", "real-name|2", "proptest|1|dev",
    ]);
    expect(names("go.mod", "module example.com/x\n\ngo 1.22\n\nrequire (\n\tgithub.com/A/b v1.2.3\n\tgolang.org/x/net v0.20.0 // indirect\n)\nrequire github.com/c/d/v2 v2.0.1\n")).toEqual(["github.com/A/b|v1.2.3", "github.com/c/d/v2|v2.0.1"]);
  });

  it("finds manifests with their lockfile and leaves out samples and vendored code", () => {
    const paths = ["package.json", "pnpm-lock.yaml", "packages/a/package.json", "examples/x/package.json", "node_modules/y/package.json", "tests/fixtures/package.json", "Gemfile", "api/go.mod"];
    const found = findManifests(new FileTree(paths.map((path) => ({ path, size: 1, symlink: false }))));
    expect(found.manifests).toEqual([
      { path: "package.json", ecosystem: "npm", lockfile: "pnpm-lock.yaml" },
      { path: "api/go.mod", ecosystem: "Go", lockfile: null },
      { path: "packages/a/package.json", ecosystem: "npm", lockfile: "pnpm-lock.yaml" },
    ]);
    expect(found.unsupported).toEqual(["Gemfile"]);
  });

  it("accepts only names a registry could have", () => {
    for (const bad of ["../x", "a/../b", "a b", "", "@/x", "https://x"]) expect(isPackageName("npm", bad), bad).toBe(false);
    expect(isPackageName("Go", "github.com/../../x")).toBe(false);
    expect(isPackageName("Go", "gopkg.in/yaml.v3")).toBe(true);
  });
});

describe("lockfiles", () => {
  it("reads npm, pnpm, Yarn, Cargo and Python locks", () => {
    const npm = parseLockfile("package-lock.json", JSON.stringify({ packages: { "node_modules/a": { version: "1.2.3" }, "packages/x/node_modules/a": { version: "2.0.0" } } }), "packages/x/package.json");
    expect(npm("a", "^2")).toBe("2.0.0");
    expect(parseLockfile("package-lock.json", '{"dependencies":{"a":{"version":"1.0.0"}}}', "package.json")("a", "")).toBe("1.0.0");
    const pnpm = parseLockfile("pnpm-lock.yaml", "importers:\n  .:\n    dependencies:\n      a:\n        specifier: ^1\n        version: 1.4.0(b@2.0.0)\n  packages/x:\n    devDependencies:\n      a:\n        version: 3.0.0\n", "packages/x/package.json");
    expect(pnpm("a", "")).toBe("3.0.0");
    const yarn1 = parseLockfile("yarn.lock", '# yarn\n\na@^1.0.0, a@^1.1.0:\n  version "1.9.0"\n\n"@s/b@^2.0.0":\n  version "2.1.0"\n', "package.json");
    expect([yarn1("a", "^1.1.0"), yarn1("@s/b", "^2.0.0"), yarn1("a", "^9")]).toEqual(["1.9.0", "2.1.0", null]);
    expect(parseLockfile("yarn.lock", '"@s/b@npm:^2.0.0, @s/b@npm:^2.1.0":\n  version: 2.4.0\n', "package.json")("@s/b", "^2.1.0")).toBe("2.4.0");
    const cargo = parseLockfile("Cargo.lock", '[[package]]\nname="a"\nversion="1.0.1"\n[[package]]\nname="b"\nversion="1.0.0"\n[[package]]\nname="b"\nversion="2.0.0"', "Cargo.toml");
    expect([cargo("a", ""), cargo("b", "")]).toEqual(["1.0.1", null]);
    expect(parseLockfile("uv.lock", '[[package]]\nname="my-lib"\nversion="3.1"', "pyproject.toml")("My_Lib", "")).toBe("3.1");
  });
});

describe("versions", () => {
  it.each([
    ["npm", "^1.0.0", null, "1.9.0", "current"], ["npm", "^1.0.0", null, "2.0.0", "behind"], ["npm", "^1.0.0", "1.2.0", "1.9.0", "update"],
    ["npm", ">=1", null, "9.0.0", "current"], ["npm", "~1.2.0", null, "1.9.0", "update"], ["npm", "^0.3.0", null, "0.4.0", "behind"], ["npm", "^2.0.0", "2.0.0", "1.9.0", "current"],
    ["crates.io", "1.0", null, "1.9.0", "current"], ["crates.io", "0.3", null, "0.4.1", "behind"], ["crates.io", ">=1, <3", null, "2.5.0", "current"],
    ["PyPI", "", null, "3.0", "current"], ["PyPI", ">=4.2,<5", null, "5.1", "behind"], ["PyPI", "==2.1.0", "2.1.0", "2.32.0", "update"], ["PyPI", "^8.1", null, "9.0", "behind"], ["PyPI", "~=8.0", null, "8.9", "current"],
    ["Go", "v0.20.0", "0.20.0", "v0.30.0", "update"], ["Go", "v1.2.3", "1.2.3", "v1.2.3", "current"], ["Go", "v0.0.0-20200101000000-abcdefabcdef", "0.0.0-20200101000000-abcdefabcdef", "v0.9.0", "update"],
    ["npm", "^1.0.0", null, "not a version", "unknown"],
  ] as const)("%s %s (%s) against %s is %s", (ecosystem, spec, resolved, latest, expected) => {
    expect(compareToLatest(ecosystem, spec, resolved, latest)).toBe(expected);
  });

  it("knows exact pins and the lowest version of a range", () => {
    expect(exactVersion("npm", "1.2.3")).toBe("1.2.3");
    expect(exactVersion("npm", "^1.2.3")).toBeNull();
    expect(exactVersion("PyPI", "==2.0")).toBe("2.0");
    expect(exactVersion("PyPI", "==2.*")).toBeNull();
    expect(exactVersion("crates.io", "1.2.3")).toBeNull();
    expect(exactVersion("Go", "v1.2.3")).toBe("1.2.3");
    expect(lowestVersion("npm", "^1.2.0 || ^3")).toBe("1.2.0");
    expect(lowestVersion("npm", "*")).toBeNull();
    expect(lowestVersion("PyPI", ">=4.2,<5")).toBe("4.2");
    expect(lowestVersion("PyPI", "")).toBeNull();
  });

  it("applies Python specifiers", () => {
    expect(pythonAllows("~=1.4.2", "1.4.9")).toBe(true);
    expect(pythonAllows("~=1.4.2", "1.5.0")).toBe(false);
    expect(pythonAllows("==1.*", "1.7")).toBe(true);
    expect(pythonAllows("!=2.0,>1", "2.0")).toBe(false);
    expect(pythonAllows("^0.3.1", "0.4.0")).toBe(false);
  });
});

describe("registries", () => {
  it("asks each registry in its own way", async () => {
    const { fetch, calls } = fakeFetch([], (url) => {
      if (url.includes("npmjs")) return { status: 200, body: '{"version":"1.0.0"}' };
      if (url.includes("crates")) return { status: 200, body: '{"crate":{"max_stable_version":"2.0.0"}}' };
      if (url.includes("golang")) return { status: 200, body: '{"Version":"v3.0.0"}' };
      return { status: 200, body: '{"info":{"version":"4.0"}}' };
    });
    expect(await fetchLatestVersion("npm", "@s/b", { fetch })).toBe("1.0.0");
    expect(await fetchLatestVersion("crates.io", "serde", { fetch })).toBe("2.0.0");
    expect(await fetchLatestVersion("Go", "github.com/BurntSushi/toml", { fetch })).toBe("v3.0.0");
    expect(await fetchLatestVersion("PyPI", "My_Lib", { fetch })).toBe("4.0");
    expect(calls.map((c) => c.url)).toEqual([
      "https://registry.npmjs.org/%40s%2Fb/latest", "https://crates.io/api/v1/crates/serde", "https://proxy.golang.org/github.com/!burnt!sushi/toml/@latest", "https://pypi.org/pypi/my-lib/json",
    ]);
  });

  it("keeps only advisories that cover the version", async () => {
    const { fetch } = fakeFetch();
    const found = await fetchAdvisories("npm", [{ name: "photo-dates", version: "1.4.0" }, { name: "photo-dates", version: "2.0.0" }, { name: "tiny-tokens", version: "3.2.0" }], { fetch });
    expect(found.get("photo-dates@1.4.0")).toEqual([{ id: "GHSA-aaaa-bbbb-cccc", title: "Prototype pollution in photo-dates", severity: "high", url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc" }]);
    expect(found.get("photo-dates@2.0.0")).toEqual([]);
    expect(found.get("tiny-tokens@3.2.0")).toEqual([]);
  });

  it("merges OSV records of one flaw and keeps a match whose details fail", async () => {
    const query = [{ name: "requests", version: "2.1.0" }];
    const merged = await fetchAdvisories("PyPI", query, { fetch: fakeFetch().fetch });
    expect(merged.get("requests@2.1.0")).toMatchObject([{ id: "GHSA-rrrr-qqqq-ssss", severity: "moderate" }]);
    const failing = fakeFetch(undefined, (url) => (url.includes("/vulns/") ? { status: 500, body: "" } : undefined));
    const kept = await fetchAdvisories("PyPI", query, { fetch: failing.fetch });
    expect(kept.get("requests@2.1.0")?.every((a) => a.severity === "unknown")).toBe(true);
    expect(kept.get("requests@2.1.0")?.length).toBeGreaterThan(0);
  });
});
