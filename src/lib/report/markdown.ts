import { formatDate, SEVERITY_LABEL, STATUS_LABEL, verdict } from "./presentation";
import { SEVERITIES, type Evidence, type Report } from "./schema";

/** Repository names, headings and descriptions are untrusted: they must not turn into markup or mentions. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/[\\`*_{}[\]<>#|~]/g, "\\$&")
    .replace(/^(\s*)([-+]|\d+[.)])(?=\s)/, "$1\\$2")
    .replace(/@(?=[a-z\d])/gi, "@\u200b")
    .replace(/https?:\/\//gi, (match) => match.replace(":", ":\u200b"))
    .trim();
}
const e = escapeMarkdown;
const link = ({ label, url }: Evidence) => (url ? `[${e(label)}](${url.replace(/[()\s<>]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`)})` : e(label));

export function toMarkdown(report: Report): string {
  const { repository: repo, score } = report;
  const count = (value: number | null) => (value === null ? "unavailable" : value.toLocaleString("en-US"));
  const out: string[] = [
    `# RepoPilot report: ${e(`${repo.owner}/${repo.name}`)}`,
    "",
    `**Health score: ${score.overall === null ? "not available" : `${score.overall} / 100`}** (${verdict(score.overall)})`,
    "",
    score.explanation,
    "",
    `Scanned on ${formatDate(report.generatedAt)} at ${e(repo.ref)}, commit [\`${repo.sha.slice(0, 7)}\`](${repo.url}/commit/${repo.sha}).`,
    "",
    "## Score by category",
    "",
    "| Category | Earned | Assessed | Weight |",
    "| --- | ---: | ---: | ---: |",
    ...report.categories.map((c) => `| ${c.label} | ${c.assessed ? c.earned : "–"} | ${c.assessed} | ${c.weight} |`),
    "",
  ];

  for (const severity of SEVERITIES) {
    const findings = report.findings.filter((finding) => finding.severity === severity);
    out.push(`## ${SEVERITY_LABEL[severity].title} (${findings.length})`, "");
    if (findings.length === 0) out.push(SEVERITY_LABEL[severity].empty, "");
    for (const finding of findings) {
      out.push(`### ${e(finding.title)}`, "", e(finding.description), "", `- **Why it matters:** ${e(finding.why)}`, `- **Suggested fix:** ${e(finding.fix)}`);
      if (finding.evidence.length) out.push(`- **Evidence:** ${finding.evidence.map(link).join(", ")}`);
      if (finding.docs) out.push(`- **Read more:** ${link(finding.docs)}`);
      out.push("");
    }
  }

  out.push("## All checks", "");
  for (const category of report.categories) {
    out.push(`### ${category.label}: ${category.summary}`, "", "| Check | Result | Points | Explanation |", "| --- | --- | ---: | --- |");
    for (const check of category.checks) {
      const scored = check.status === "pass" || check.status === "partial" || check.status === "fail";
      out.push(`| ${e(check.label)} | ${STATUS_LABEL[check.status]} | ${scored ? `${check.earned} / ${check.max}` : "–"} | ${e(check.explanation)} |`);
    }
    out.push("");
  }

  out.push(
    "## Repository",
    "",
    ...(repo.description ? [`> ${e(repo.description)}`, ""] : []),
    `- **Address:** <${repo.url}>`,
    `- **Licence detected:** ${repo.licence ? e(repo.licence) : "none identified"}`,
    `- **Stars / forks:** ${count(repo.stars)} / ${count(repo.forks)}`,
    `- **Open issues / pull requests:** ${count(repo.openIssues)} / ${count(repo.openPulls)}`,
    `- **Created:** ${formatDate(repo.createdAt)}`,
    `- **Last commit:** ${repo.lastCommitAt ? formatDate(repo.lastCommitAt) : "unavailable"}`,
    `- **Archived:** ${repo.archived ? "yes" : "no"}`,
    `- **Languages:** ${report.languages.map((l) => `${e(l.name)} ${l.percent}%`).join(", ") || "none reported"}`,
    `- **Detected technologies:** ${report.technologies.map((t) => e(t.name)).join(", ") || "none"}`,
    "",
  );

  if (report.dependencies.length) {
    const state = { current: "up to date", update: "update available", behind: "breaking release behind", unknown: "could not be verified" };
    out.push("## Direct dependencies", "", "| Package | Declared | Resolved | Newest | State | Advisories |", "| --- | --- | --- | --- | --- | ---: |");
    for (const d of report.dependencies) {
      out.push(`| \`${d.name}\`${d.dev ? " (dev)" : ""} | ${e(d.declared)} | ${e(d.resolved ?? "–")} | ${e(d.latest ?? "unavailable")} | ${state[d.state]} | ${d.advisories ?? "unavailable"} |`);
    }
    out.push("");
  }
  if (report.notes.length) out.push("## Gaps in this scan", "", ...report.notes.map((note) => `- ${e(note)}`), "");
  out.push("---", "", "Created with RepoPilot. It reads files and public metadata; it does not run any code from the repository.", "");
  return out.join("\n");
}

export const markdownFileName = ({ repository }: Report) =>
  `repopilot-${repository.owner}-${repository.name}`.toLowerCase().replace(/[^a-z\d.-]+/g, "-") + ".md";
