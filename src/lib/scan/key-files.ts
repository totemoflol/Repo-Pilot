import type { FileTree } from "@/lib/github/files";

/** Where projects keep the files RepoPilot looks for. */

const inProjectFolders = (name: string) => new RegExp(`^(?:\\.github/|docs/)?${name}$`, "i");

export const PATTERNS = {
  readme: inProjectFolders("readme(?:\\.(?:md|markdown|mdx|rst|txt|adoc|org))?"),
  contributing: inProjectFolders("contributing(?:\\.(?:md|markdown|rst|txt|adoc))?"),
  codeOfConduct: inProjectFolders("code[-_]of[-_]conduct(?:\\.(?:md|markdown|rst|txt|adoc))?"),
  security: inProjectFolders("security(?:\\.(?:md|markdown|rst|txt|adoc))?"),
  changelog: /^(?:docs\/)?(?:changelog|changes|history|news|release[-_]?notes|releases)(?:\.(?:md|markdown|rst|txt|adoc))?$/i,
  licence: /^(?:licen[cs]e|copying|unlicense)(?:[-._][\w.-]+)?$/i,
  issueTemplate: /^(?:(?:\.github\/|docs\/)?issue_template(?:\.(?:md|txt))?|(?:\.github\/|docs\/)?issue_template\/(?!config\.ya?ml$)[^/]+\.(?:md|ya?ml))$/i,
  pullRequestTemplate: /^(?:\.github\/|docs\/)?pull_request_template(?:\.(?:md|txt)|\/[^/]+\.(?:md|txt))?$/i,
  codeowners: /^(?:\.github\/|docs\/)?CODEOWNERS$/,
  dependabot: /^\.github\/dependabot\.ya?ml$/,
  renovate: /^(?:(?:\.github\/|\.gitlab\/)?renovate\.json5?|\.renovaterc(?:\.json5?)?)$/,
  workflow: /^\.github\/workflows\/[^/]+\.ya?ml$/,
  otherCi: /^(?:\.circleci\/config\.yml|\.travis\.yml|\.gitlab-ci\.yml|azure-pipelines\.yml|appveyor\.yml|\.appveyor\.yml|Jenkinsfile|\.drone\.yml|\.cirrus\.yml|\.buildkite\/pipeline\.ya?ml)$/,
} as const;

const rank = (path: string) => (path.includes("/") ? (path.startsWith(".github/") ? 0 : 2) : 1);

/** GitHub's own order: .github, then the root, then docs. Markdown before other formats. */
export function pickFile(tree: FileTree, pattern: RegExp): string | null {
  const found = tree.filter(pattern).map((file) => file.path);
  found.sort((a, b) => rank(a) - rank(b) || Number(!/\.(md|markdown)$/i.test(a)) - Number(!/\.(md|markdown)$/i.test(b)) || a.localeCompare(b));
  return found[0] ?? null;
}

/** Folders whose manifests and tests say nothing about the project itself. */
export const FOREIGN_FOLDER = /(?:^|\/)(?:node_modules|vendor|third[-_]party|bower_components|dist|\.yarn|site-packages)\//i;
export const SAMPLE_FOLDER = /(?:^|\/)(?:fixtures?|__fixtures__|examples?|samples?|templates?|testdata|test|tests|__tests__|e2e|demos?|benchmarks?)\//i;
