import type { Advisory, Dependency } from "@/lib/dependencies/types";
import { compareToLatest } from "@/lib/dependencies/versions";
import type { Evidence } from "@/lib/report/schema";
import { plural } from "@/lib/utils";
import { ResultBuilder } from "./result";
import type { AnalysisContext, Analyzer } from "./types";

const LOCK = { id: "lockfile", label: "Reproducible versions", max: 4 };
const FRESH = { id: "outdated", label: "Up-to-date dependencies", max: 8 };
const SAFE = { id: "vulnerabilities", label: "Known vulnerabilities", max: 8 };

export const stateOf = (d: Dependency) => (d.latest.ok ? compareToLatest(d.ecosystem, d.spec, d.resolved, d.latest.value) : "unknown");

const list = (items: string[], limit = 8) => items.slice(0, limit).join(", ") + (items.length > limit ? ` and ${items.length - limit} more` : "");
const rank: Record<Advisory["severity"], number> = { critical: 4, high: 3, unknown: 2, moderate: 1, low: 0 };

export const dependencyAnalyzer: Analyzer = {
  id: "dependencies",
  label: "Dependency maintenance",
  weight: 20,
  analyze(context) {
    const r = new ResultBuilder("dependencies", context);
    const { manifests, unsupported, dependencies, notChecked } = context.dependencies;
    const readable = manifests.filter((manifest) => manifest.parsed.ok);
    const all = (status: "unavailable" | "not_applicable", explanation: string, evidence?: Evidence[]) => {
      for (const check of [LOCK, FRESH, SAFE]) r.check({ ...check, status, explanation, evidence });
      return r.build();
    };

    if (manifests.length === 0) {
      if (unsupported.length > 0) {
        return all("unavailable", `RepoPilot cannot read ${list(unsupported)} yet, so these dependencies were not checked.`, unsupported.slice(0, 4).map((p) => r.file(p)));
      }
      if (context.tree.truncated) return all("unavailable", "GitHub cut the file list short, and no dependency manifest was in the part it sent.");
      return all("not_applicable", "No dependency manifest was found.");
    }
    for (const manifest of manifests) {
      if (manifest.parsed.ok) continue;
      r.finding({
        id: `manifest-${manifest.path}`,
        severity: "warning",
        title: `${manifest.path} could not be read`,
        description: `${manifest.parsed.reason} Its dependencies are missing from this report.`,
        why: "A manifest with a mistake in it also stops package managers and update tools.",
        fix: "Check that the file is valid. If it is, RepoPilot's reader has a gap that is worth an issue.",
        evidence: [r.file(manifest.path)],
      });
    }
    if (readable.length === 0) return all("unavailable", "No dependency manifest could be read.");
    if (dependencies.length === 0) return all("not_applicable", "The manifests declare no dependencies from a package registry.", readable.map((m) => r.file(m.path)));

    checkLockfiles(r, context);
    const scope = `${plural(dependencies.length, "direct dependency", "direct dependencies")}${notChecked ? ` (${notChecked} more were not looked up)` : ""}`;
    checkVersions(r, dependencies, scope);
    checkAdvisories(r, dependencies, scope);
    return r.build();
  },
};

function checkLockfiles(r: ResultBuilder, context: AnalysisContext) {
  const used = context.dependencies.manifests.flatMap((manifest) =>
    manifest.parsed.ok && manifest.parsed.value.dependencies.length > 0 ? [{ ...manifest, dependencies: manifest.parsed.value.dependencies }] : [],
  );
  const pinned = (path: string) => {
    const own = context.dependencies.dependencies.filter((d) => d.manifest === path);
    return own.length > 0 && own.every((d) => d.resolved);
  };
  const open = used.filter((manifest) => !manifest.lockfile && !pinned(manifest.path));
  const locks = [...new Set(used.flatMap((m) => (m.lockfile ? [m.lockfile] : [])))].map((path) => r.file(path));
  if (open.length === 0) {
    r.check({ ...LOCK, status: "pass", explanation: locks.length > 0 ? "A lockfile fixes the installed versions." : "Every version is pinned exactly.", evidence: locks });
    return;
  }
  const evidence = open.slice(0, 4).map((manifest) => r.file(manifest.path));
  const names = list(open.map((manifest) => manifest.path), 4);
  const some = open.length < used.length;
  r.check({ ...LOCK, earned: some ? 2 : 0, status: some ? "partial" : "fail", explanation: `No lockfile or exact pins for ${names}.`, evidence });
  r.finding({
    id: "lockfile",
    severity: "recommendation",
    title: "Installed versions are not fixed",
    description: `${names} ${open.length === 1 ? "has" : "have"} no lockfile next to ${open.length === 1 ? "it" : "them"} or in the root folder.`,
    why: "Two installs a week apart can fetch different versions, so a bug may appear on one machine only.",
    fix: "Commit the lockfile your package manager writes. Libraries sometimes leave it out on purpose, because their users ignore it; for contributors and CI it still helps.",
    evidence,
  });
}

function checkVersions(r: ResultBuilder, dependencies: Dependency[], scope: string) {
  const states = dependencies.map((dependency) => ({ dependency, state: stateOf(dependency) }));
  const known = states.filter((entry) => entry.state !== "unknown");
  if (known.length < dependencies.length / 2) {
    const failed = dependencies.find((d) => !d.latest.ok)?.latest;
    r.check({ ...FRESH, status: "unavailable", explanation: `The newest version could be verified for only ${known.length} of ${scope}.${failed && !failed.ok ? ` ${failed.reason}` : ""}` });
    return;
  }
  const behind = known.filter((entry) => entry.state === "behind").map((entry) => entry.dependency);
  const updates = known.filter((entry) => entry.state === "update").length;
  const share = behind.length / known.length;
  const goNote = dependencies.some((d) => d.ecosystem === "Go") ? " New major versions of Go modules have a new name and are not detected." : "";
  const evidence = [...new Set(behind.map((d) => d.manifest))].slice(0, 4).map((path) => r.file(path));
  r.check({
    ...FRESH,
    earned: Math.round(FRESH.max * (1 - share) * 10) / 10,
    status: behind.length === 0 ? "pass" : share < 0.5 ? "partial" : "fail",
    explanation: `${behind.length} of ${known.length} verified dependencies are a breaking release behind, ${updates} have a smaller update. Looked at ${scope}.${goNote}`,
    evidence,
  });
  if (behind.length === 0) return;
  r.finding({
    id: "outdated",
    severity: share >= 0.25 ? "warning" : "recommendation",
    title: `${plural(behind.length, "dependency is", "dependencies are")} a breaking release behind`,
    description: list(behind.map((d) => `${d.name} ${d.resolved ?? d.spec} → ${d.latest.ok ? d.latest.value : "?"}`)) + ".",
    why: "Old major versions stop receiving fixes, and the step to the newest one grows with every release that is skipped.",
    fix: "Update one package at a time, read its migration notes and run the tests in between.",
    evidence,
  });
}

function checkAdvisories(r: ResultBuilder, dependencies: Dependency[], scope: string) {
  const checked = dependencies.flatMap((d) => (d.advisories.ok ? [{ ...d, found: d.advisories.value }] : []));
  if (checked.length < dependencies.length / 2 || checked.length === 0) {
    const failed = dependencies.find((d) => !d.advisories.ok)?.advisories;
    r.check({ ...SAFE, status: "unavailable", explanation: `Advisories could be looked up for only ${checked.length} of ${scope}.${failed && !failed.ok ? ` ${failed.reason}` : ""}` });
  }
  const affected = checked.filter((d) => d.found.length > 0);
  const certain = affected.filter((d) => d.resolved);
  const possible = affected.filter((d) => !d.resolved);
  const worst = Math.max(-1, ...certain.flatMap((d) => d.found.map((a) => rank[a.severity])));

  if (checked.length >= dependencies.length / 2 && checked.length > 0) {
    const missed = dependencies.length - checked.length;
    const gap = missed > 0 ? ` ${plural(missed, "dependency", "dependencies")} could not be looked up.` : "";
    const base = `Looked at ${scope}; packages they pull in were not checked.${gap}`;
    if (certain.length > 0) {
      const earned = worst >= rank.high ? 0 : worst >= rank.moderate ? 3 : 6;
      r.check({ ...SAFE, earned, status: earned ? "partial" : "fail", explanation: `${plural(certain.length, "dependency has", "dependencies have")} known advisories in the version that is used. ${base}`, evidence: advisoryLinks(certain) });
    } else if (possible.length > 0) {
      r.check({ ...SAFE, earned: 6, status: "partial", explanation: `${plural(possible.length, "version range")} still lets in versions with known advisories. Which version is installed is not known. ${base}`, evidence: advisoryLinks(possible) });
    } else {
      r.check({ ...SAFE, status: "pass", explanation: `No known advisory for the versions that were looked up. ${base}` });
    }
  }

  for (const d of certain) {
    const top = Math.max(...d.found.map((a) => rank[a.severity]));
    r.finding({
      id: `advisory-${d.ecosystem}-${d.name}-${d.resolved}`,
      severity: top >= rank.high && !d.dev ? "critical" : top === rank.low ? "recommendation" : "warning",
      title: `${d.name} ${d.resolved} has ${plural(d.found.length, "known advisory", "known advisories")}`,
      description: list(d.found.map((a) => `${a.title.slice(0, 160)} (${a.severity === "unknown" ? "severity not given" : a.severity})`), 4) + ".",
      why: d.dev
        ? "It is used for development only, so users are usually not affected, but developers' machines and CI can be."
        : "The project uses a version with a published weakness. Whether it can be exploited depends on how the package is used.",
      fix: `Update ${d.name}${d.latest.ok ? ` (newest version: ${d.latest.value})` : ""} to a version outside the affected range, and check the advisory for details.`,
      evidence: [r.file(d.manifest), ...advisoryLinks([d])],
    });
  }
  if (possible.length > 0) {
    r.finding({
      id: "advisory-ranges",
      severity: "recommendation",
      title: "Version ranges still allow releases with known advisories",
      description: `${list(possible.map((d) => `${d.name} ${d.spec}`))}. The oldest version each range allows was looked up, because no exact version is known.`,
      why: "A fresh install usually gets a newer, fixed version. An existing install may stay on the affected one.",
      fix: "Raise the lower end of these ranges to the first fixed version.",
      evidence: advisoryLinks(possible),
    });
  }
}

function advisoryLinks(dependencies: { name: string; found: Advisory[] }[]): Evidence[] {
  return dependencies
    .flatMap((d) => d.found.map((a) => ({ a, label: `${a.id} (${d.name})`, url: a.url })))
    .sort((x, y) => rank[y.a.severity] - rank[x.a.severity])
    .slice(0, 6)
    .map(({ label, url }) => ({ label, url }));
}
