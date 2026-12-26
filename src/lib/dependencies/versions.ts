import semver from "semver";
import type { Ecosystem } from "./types";

/**
 * current: the project gets the newest release. update: a newer release exists
 * without a breaking version step. behind: the newest release is a breaking
 * step away (another major version, or another minor version below 1.0).
 */
export type VersionState = "current" | "update" | "behind" | "unknown";

/** Exact version when the manifest itself pins one. */
export function exactVersion(ecosystem: Ecosystem, spec: string): string | null {
  if (ecosystem === "npm") return semver.valid(spec.replace(/^=\s*/, ""));
  if (ecosystem === "Go") return semver.valid(spec.replace(/\+incompatible$/, ""));
  if (ecosystem === "crates.io") return spec.startsWith("=") && !spec.includes(",") ? semver.valid(spec.slice(1).trim()) : null;
  return /^={2,3}(\d[\w.+!-]*)$/.exec(spec)?.[1] ?? (/^\d+(?:\.\d+)*$/.test(spec) ? spec : null);
}

const cargoRange = (spec: string) => spec.split(",").map((part) => part.trim().replace(/^(?=\d)/, "^")).join(" ");

/** Oldest version a range lets in. The one to ask about when nothing exact is known. */
export function lowestVersion(ecosystem: Ecosystem, spec: string): string | null {
  if (ecosystem === "PyPI") {
    for (const clause of spec.split(",")) {
      const match = /^(?:>=|~=|==|\^|~)(\d+(?:\.\d+)*)/.exec(clause);
      if (match?.[1]) return match[1];
    }
    return null;
  }
  const range = ecosystem === "crates.io" ? cargoRange(spec) : spec;
  if (!semver.validRange(range) || /^(?:\*|x|latest)?$/.test(range.trim())) return null;
  return semver.minVersion(range)?.version ?? null;
}

export function compareToLatest(ecosystem: Ecosystem, spec: string, resolved: string | null, latest: string): VersionState {
  if (ecosystem === "PyPI") {
    if (!resolved && (!spec || pythonAllows(spec, latest))) return "current";
    const base = resolved ?? lowestVersion(ecosystem, spec) ?? /(\d+(?:\.\d+)*)/.exec(spec)?.[1];
    const from = base ? release(base) : null;
    const to = release(latest);
    if (!from || !to) return "unknown";
    if (compareRelease(from, to) >= 0) return "current";
    return breaking(from, to) ? "behind" : "update";
  }

  const to = semver.parse(latest);
  if (!to) return "unknown";
  if (!resolved) {
    const range = ecosystem === "crates.io" ? cargoRange(spec) : spec;
    if (!semver.validRange(range)) return "unknown";
    if (!semver.gtr(to, range)) return "current";
  }
  const from = semver.parse(resolved ?? lowestVersion(ecosystem, spec));
  if (!from) return "unknown";
  if (semver.gte(from, to)) return "current";
  // Go modules below 1.0 (golang.org/x/...) move their minor version all the time without breaking.
  if (ecosystem === "Go") return from.major === to.major || from.major === 0 ? "update" : "behind";
  return breaking([from.major, from.minor], [to.major, to.minor]) ? "behind" : "update";
}

type Release = number[];
const breaking = (from: Release, to: Release) => from[0] !== to[0] || (from[0] === 0 && (from[1] ?? 0) !== (to[1] ?? 0));

function release(version: string): Release | null {
  const match = /^(?:\d+!)?(\d+(?:\.\d+)*)/.exec(version);
  return match?.[1] ? match[1].split(".").map(Number) : null;
}

function compareRelease(a: Release, b: Release): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

/** Whether a Python version specifier (PEP 440, plus Poetry's ^ and ~) lets a release in. */
export function pythonAllows(spec: string, version: string): boolean {
  const target = release(version);
  if (!target) return false;
  return spec.split(",").filter((clause) => clause && clause !== "*").every((clause) => {
    const match = /^(===|~=|==|!=|<=|>=|<|>|\^|~)?v?(\d+(?:\.\d+)*)(\.\*)?/.exec(clause);
    if (!match?.[2]) return false;
    const operator = match[1] ?? "==";
    const wanted = match[2].split(".").map(Number);
    const order = compareRelease(target, wanted);
    const samePrefix = (length: number) => compareRelease(target.slice(0, length), wanted.slice(0, length)) === 0;
    switch (operator) {
      case "==":
      case "===":
        return match[3] ? samePrefix(wanted.length) : order === 0;
      case "!=":
        return match[3] ? !samePrefix(wanted.length) : order !== 0;
      case ">=":
        return order >= 0;
      case "<=":
        return order <= 0;
      case ">":
        return order > 0;
      case "<":
        return order < 0;
      case "~=":
        return order >= 0 && samePrefix(wanted.length - 1);
      case "~":
        return order >= 0 && samePrefix(Math.min(2, wanted.length));
      default: {
        // ^1.2 keeps the first part that is not zero.
        const fixed = wanted.findIndex((part) => part !== 0);
        return order >= 0 && samePrefix(fixed === -1 ? wanted.length : fixed + 1);
      }
    }
  });
}
