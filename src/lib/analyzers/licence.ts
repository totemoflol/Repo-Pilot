import { FOREIGN_FOLDER, PATTERNS } from "@/lib/scan/key-files";
import { baseId, idsInExpression, identifyLicence, isOsiApproved } from "./licence-text";
import { ResultBuilder } from "./result";
import type { AnalysisContext, Analyzer } from "./types";

const DOCS = { label: "Choose a License", url: "https://choosealicense.com/" };

export function detectLicence(context: AnalysisContext) {
  const { tree, contents, repo, ref } = context;
  const files = tree.filter(PATTERNS.licence).map((file) => file.path);
  const read = files.map((path) => {
    const content = contents.get(path);
    return { path, readable: Boolean(content?.ok), id: content?.ok ? identifyLicence(content.value) : null };
  });
  // GitHub looks at the default branch only, so its answer counts only when that was scanned.
  const github = ref.name === repo.defaultBranch ? repo.licenseSpdx : null;
  const ids = [...new Set(read.flatMap((file) => (file.id ? [file.id] : [])))];
  if (ids.length === 0 && github && github !== "NOASSERTION" && files.length > 0) ids.push(github);
  const declared = context.dependencies.manifests.flatMap((manifest) =>
    manifest.parsed.ok && manifest.parsed.value.licence && !FOREIGN_FOLDER.test(manifest.path) && !manifest.path.includes("/")
      ? [{ path: manifest.path, licence: manifest.parsed.value.licence }]
      : [],
  );
  return { files, ids, declared, unidentified: read.filter((file) => file.readable && !file.id), unreadable: read.filter((file) => !file.readable) };
}

export const licenceAnalyzer: Analyzer = {
  id: "licence",
  label: "Licence",
  weight: 15,
  analyze(context) {
    const r = new ResultBuilder("licence", context);
    const { files, ids, declared, unidentified, unreadable } = detectLicence(context);
    const evidence = files.map((path) => r.file(path));
    const names = ids.join(", ");

    if (files.length === 0) {
      const mention = declared[0];
      const description = mention
        ? `No licence file was found in the root folder. ${mention.path} only names “${mention.licence.slice(0, 60)}”.`
        : "No licence file was found in the root folder.";
      r.check({ id: "licence-file", label: "Licence file", max: 7, status: "fail", explanation: description });
      r.check({ id: "licence-known", label: "Recognised licence", max: 6, status: "fail", explanation: "There is no licence text to recognise." });
      r.finding({
        id: "licence-file",
        severity: "critical",
        title: "There is no licence file",
        description,
        why: "Without a licence, default copyright applies: others may look at the code on GitHub but generally have no permission to use, change or share it.",
        fix: "Pick a licence and add its full text as LICENSE in the root folder.",
        evidence: mention ? [r.file(mention.path)] : [],
        docs: DOCS,
      });
    } else {
      r.check({ id: "licence-file", label: "Licence file", max: 7, status: "pass", explanation: "A licence file is present. That alone does not say what it allows.", evidence });
      const restricted = ids.filter((id) => !isOsiApproved(id));
      if (ids.length === 0 && unidentified.length === 0 && unreadable.length > 0) {
        r.check({ id: "licence-known", label: "Recognised licence", max: 6, status: "unavailable", explanation: "The licence file could not be read, so its text was not identified.", evidence });
      } else if (ids.length === 0) {
        r.check({ id: "licence-known", label: "Recognised licence", max: 6, earned: 1, status: "partial", explanation: "The text matches no licence RepoPilot or GitHub recognises.", evidence });
        r.finding({
          id: "licence-unknown",
          severity: "warning",
          title: "The licence could not be identified",
          description: "A licence file exists, but its text matches no standard licence. It may be custom, changed or incomplete.",
          why: "Companies and package tools rely on standard identifiers. An unknown text has to be read by a person before the code can be used.",
          fix: "Use the unchanged text of a standard licence. If the terms are custom on purpose, say so in the README.",
          evidence,
          docs: DOCS,
        });
      } else if (restricted.length > 0) {
        r.check({ id: "licence-known", label: "Recognised licence", max: 6, earned: 4, status: "partial", explanation: `The text looks like ${names}. RepoPilot does not know ${restricted.join(", ")} as approved by the Open Source Initiative.`, evidence });
        r.finding({
          id: "licence-restricted",
          severity: "warning",
          title: `${restricted.join(", ")} is not on the list of OSI-approved licences`,
          description: `The licence text was recognised as ${names}. A licence file does not by itself make a project open source.`,
          why: "Licences outside that list often limit commercial use, hosting or changes, which surprises people who expect an open-source project.",
          fix: "If open source is the goal, choose an OSI-approved licence. If the limits are intended, state them clearly in the README.",
          evidence,
          docs: { label: "OSI: Approved licences", url: "https://opensource.org/licenses" },
        });
      } else {
        r.check({ id: "licence-known", label: "Recognised licence", max: 6, status: "pass", explanation: `The text was recognised as ${names}, which the Open Source Initiative has approved. This is not legal advice.`, evidence });
      }
    }

    const claims = declared.filter((entry) => files.length > 0 && ids.length > 0 && entry.licence);
    if (claims.length === 0) {
      r.check({ id: "licence-consistent", label: "Manifest agrees with the licence file", max: 2, status: "not_applicable", explanation: "There is no pair of licence file and manifest entry to compare." });
      return r.build();
    }
    const conflicting = claims.filter((entry) => {
      const wanted = idsInExpression(entry.licence).map(baseId);
      return !wanted.some((id) => ids.some((found) => baseId(found).toLowerCase() === id.toLowerCase()));
    });
    if (conflicting.length === 0) {
      r.check({ id: "licence-consistent", label: "Manifest agrees with the licence file", max: 2, status: "pass", explanation: `The manifest names ${claims[0]?.licence}, as the licence file does.`, evidence: claims.map((c) => r.file(c.path)) });
    } else {
      const list = conflicting.map((c) => `${c.path} says “${c.licence.slice(0, 60)}”`).join("; ");
      r.check({ id: "licence-consistent", label: "Manifest agrees with the licence file", max: 2, status: "fail", explanation: `${list}, the licence file looks like ${names}.`, evidence: conflicting.map((c) => r.file(c.path)) });
      r.finding({
        id: "licence-conflict",
        severity: "warning",
        title: "The manifest and the licence file disagree",
        description: `${list}, while the licence file looks like ${names}.`,
        why: "Package registries show the manifest's entry, the repository shows the file. Users cannot tell which terms apply.",
        fix: "Decide which licence is right and use its SPDX identifier in the manifest.",
        evidence: [...conflicting.map((c) => r.file(c.path)), ...evidence],
        docs: { label: "SPDX licence list", url: "https://spdx.org/licenses/" },
      });
    }
    return r.build();
  },
};
