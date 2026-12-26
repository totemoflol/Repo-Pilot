import { PATTERNS } from "@/lib/scan/key-files";
import { ResultBuilder } from "./result";
import type { Analyzer } from "./types";

const SHORT_README = 300;

const INSTALL_HEADING = /\b(?:install(?:ation|ing)?|set[- ]?up|getting started|quick ?start|build(?:ing)?|deploy(?:ment|ing)?)\b/i;
const INSTALL_COMMAND =
  /(?:npm (?:i|install|ci)|npx|yarn (?:add|install)|pnpm (?:add|i|install|dlx)|bun (?:add|install)|pip3? install|pipx install|uv (?:add|pip|tool)|poetry add|conda install|cargo (?:install|add)|go (?:get|install)|gem install|composer require|brew install|apt(?:-get)? install|docker (?:run|pull|compose)|git clone|dotnet add|make install)\b/;
const USAGE_HEADING = /\b(?:usage|how to use|using|examples?|quick ?start|getting started|tutorial|api|commands?|options|configuration|demo|running)\b/i;

/** Headings and code of a README. Works on Markdown, reStructuredText and plain text. */
export function readReadme(text: string) {
  const headings: string[] = [];
  const code: string[] = [];
  let prose = 0;
  let fenced = false;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (/^\s{0,3}(?:```|~~~)/.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced || /^(?: {4}|\t)\S/.test(line)) {
      code.push(line.slice(0, 500));
      return;
    }
    const next = lines[index + 1] ?? "";
    const atx = /^\s{0,3}#{1,6}\s+(.{1,200})/.exec(line) ?? /^={1,6}\s+(.{1,200})/.exec(line) ?? /<h[1-6][^>]{0,200}>(.{1,200})/i.exec(line);
    if (atx?.[1]) headings.push(atx[1]);
    else if (line.trim() && /^\s{0,3}([=~^"'-])\1{2,}\s*$/.test(next)) headings.push(line.slice(0, 200));
    else prose += line.trim().length;
    for (const inline of line.slice(0, 2000).matchAll(/`([^`]{3,200})`/g)) if (inline[1]) code.push(inline[1]);
  });
  return { headings, code, prose };
}

export const documentationAnalyzer: Analyzer = {
  id: "documentation",
  label: "Documentation",
  weight: 20,
  analyze(context) {
    const r = new ResultBuilder("documentation", context);
    const { repo } = context;

    const path = r.presence({
      id: "readme",
      label: "README",
      max: 5,
      pattern: PATTERNS.readme,
      found: "The repository has a README.",
      missing: {
        severity: "critical",
        title: "There is no README",
        description: "No README was found in the root, .github or docs folder.",
        why: "The README is the first thing visitors see. Without it they cannot tell what the project does or whether it fits their needs.",
        fix: "Add a README.md that says what the project does, how to install it and how to use it, with one short example.",
        docs: { label: "GitHub: About READMEs", url: "https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes" },
      },
    });

    const content = path ? context.contents.get(path) : undefined;
    for (const topic of [
      { id: "install", label: "Installation instructions", heading: INSTALL_HEADING, command: INSTALL_COMMAND, noun: "installation" },
      { id: "usage", label: "Usage instructions", heading: USAGE_HEADING, command: null, noun: "usage" },
    ]) {
      if (!path) {
        r.check({ id: topic.id, label: topic.label, max: 4, status: "fail", explanation: `There is no README that could hold ${topic.noun} instructions.` });
        continue;
      }
      const evidence = [r.file(path)];
      if (!content?.ok) {
        r.check({ id: topic.id, label: topic.label, max: 4, status: "unavailable", explanation: `The README could not be read: ${content?.reason ?? "it was not fetched."}`, evidence });
        continue;
      }
      const readme = readReadme(content.value);
      const heading = readme.headings.find((text) => topic.heading.test(text));
      if (heading) {
        r.check({ id: topic.id, label: topic.label, max: 4, status: "pass", explanation: `The README has a section “${plain(heading)}”.`, evidence });
      } else if (topic.command ? readme.code.some((line) => topic.command.test(line)) : readme.code.some((line) => line.trim().includes(" ") && !INSTALL_COMMAND.test(line))) {
        r.check({ id: topic.id, label: topic.label, max: 4, earned: 3, status: "partial", explanation: `The README shows code that covers ${topic.noun}, but has no section for it.`, evidence });
      } else {
        r.check({ id: topic.id, label: topic.label, max: 4, status: "fail", explanation: `No ${topic.noun} section or command was found in the README.`, evidence });
        r.finding({
          id: topic.id,
          severity: "warning",
          title: `The README has no ${topic.noun} instructions`,
          description: `RepoPilot found no heading or command about ${topic.noun} in ${path}.`,
          why: topic.id === "install" ? "People give up on a project they cannot get running in a few minutes." : "Without an example, readers have to work out from the source how the project is meant to be used.",
          fix: topic.id === "install" ? "Add an “Installation” section with the exact commands and the required versions of tools." : "Add a “Usage” section with the smallest complete example and its result.",
          evidence,
        });
      }
    }

    if (path && content?.ok && readReadme(content.value).prose < SHORT_README) {
      r.finding({
        id: "readme-short",
        severity: "recommendation",
        title: "The README is very short",
        description: `${path} holds fewer than ${SHORT_README} characters of text.`,
        why: "A few words rarely answer what a project does, who it is for and what state it is in.",
        fix: "Describe the problem the project solves, its status and its main features.",
        evidence: [r.file(path)],
      });
    }

    r.presence({
      id: "contributing",
      label: "Contribution guide",
      max: 3,
      pattern: PATTERNS.contributing,
      inheritable: true,
      found: "Contributors find out how to take part.",
      missing: {
        severity: "recommendation",
        title: "There is no contribution guide",
        description: "No CONTRIBUTING file was found.",
        why: "GitHub shows this file to everyone who opens an issue or a pull request. It saves both sides a round of questions.",
        fix: "Add CONTRIBUTING.md with the development setup, how to run the tests and what a good pull request looks like.",
        docs: { label: "GitHub: Setting guidelines for contributors", url: "https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/setting-guidelines-for-repository-contributors" },
      },
    });

    const { releases } = context.activity;
    const noted = releases.ok ? releases.value.find((release) => release.hasNotes) : undefined;
    if (noted && !context.tree.find(PATTERNS.changelog)) {
      r.check({ id: "changelog", label: "Changelog", max: 2, status: "pass", explanation: `There is no changelog file, but releases carry notes (for example ${noted.tag}).`, evidence: [r.page("Releases", "/releases")] });
    } else if (!releases.ok && !context.tree.find(PATTERNS.changelog)) {
      r.check({ id: "changelog", label: "Changelog", max: 2, status: "unavailable", explanation: `There is no changelog file, and release notes could not be checked: ${releases.reason}` });
    } else {
      r.presence({
        id: "changelog",
        label: "Changelog",
        max: 2,
        pattern: PATTERNS.changelog,
        found: "Changes between versions are written down.",
        missing: {
          severity: "recommendation",
          title: "Changes are not documented",
          description: "There is no changelog file, and no release with notes.",
          why: "Users need to know what an update changes before they install it.",
          fix: "Keep a CHANGELOG.md, or write notes for each GitHub release.",
          docs: { label: "Keep a Changelog", url: "https://keepachangelog.com/en/1.1.0/" },
        },
      });
    }

    r.presence({
      id: "code-of-conduct",
      label: "Code of conduct",
      max: 2,
      pattern: PATTERNS.codeOfConduct,
      inheritable: true,
      found: "The project states how people should treat each other.",
      missing: {
        severity: "recommendation",
        title: "There is no code of conduct",
        description: "No CODE_OF_CONDUCT file was found.",
        why: "It tells newcomers what behaviour is expected and where to turn when something goes wrong.",
        fix: `Add a CODE_OF_CONDUCT.md. GitHub offers templates under Insights > Community Standards of ${repo.name}.`,
        docs: { label: "GitHub: Adding a code of conduct", url: "https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/adding-a-code-of-conduct-to-your-project" },
      },
    });
    return r.build();
  },
};

const plain = (heading: string) => heading.replace(/<[^>]*>|[#*`_[\]]|\([^)]*\)/g, "").trim().slice(0, 60);
