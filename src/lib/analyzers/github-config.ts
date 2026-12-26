import { PATTERNS } from "@/lib/scan/key-files";
import { plural } from "@/lib/utils";
import { ResultBuilder } from "./result";
import type { Analyzer } from "./types";

export const githubConfigAnalyzer: Analyzer = {
  id: "github",
  label: "GitHub configuration",
  weight: 10,
  analyze(context) {
    const r = new ResultBuilder("github", context);
    const { tree } = context;

    const workflows = tree.filter(PATTERNS.workflow);
    const otherCi = tree.find(PATTERNS.otherCi);
    if (workflows.length > 0) {
      r.check({ id: "workflows", label: "Automated workflows", max: 2, status: "pass", explanation: `${plural(workflows.length, "GitHub Actions workflow")} found.`, evidence: workflows.slice(0, 5).map((f) => r.file(f.path)) });
    } else if (otherCi) {
      r.check({ id: "workflows", label: "Automated workflows", max: 2, status: "pass", explanation: "No GitHub Actions workflow, but another CI service is configured.", evidence: [r.file(otherCi.path)] });
    } else {
      r.check({ id: "workflows", label: "Automated workflows", max: 2, status: "fail", explanation: "Neither GitHub Actions nor another known CI service is configured." });
      r.finding({
        id: "workflows",
        severity: "warning",
        title: "Nothing runs automatically",
        description: "There are no workflows in .github/workflows and no configuration of another CI service.",
        why: "Without automation, broken changes are noticed only when somebody checks by hand.",
        fix: "Add a workflow that installs, builds and tests the project on every push and pull request.",
        docs: { label: "GitHub Actions: Quickstart", url: "https://docs.github.com/en/actions/writing-workflows/quickstart" },
      });
    }

    if (!context.repo.issuesEnabled) {
      r.check({ id: "issue-templates", label: "Issue templates", max: 2, status: "not_applicable", explanation: "Issues are switched off in this repository." });
    } else {
      r.presence({
        id: "issue-templates",
        label: "Issue templates",
        max: 2,
        pattern: PATTERNS.issueTemplate,
        inheritable: true,
        found: "Reporters are guided by an issue template.",
        missing: {
          severity: "recommendation",
          title: "There are no issue templates",
          description: "No issue template or issue form was found.",
          why: "Reports without steps, versions and expected results cost a round of questions each.",
          fix: "Add issue forms for bugs and ideas in .github/ISSUE_TEMPLATE.",
          docs: { label: "GitHub: Issue and pull request templates", url: "https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests" },
        },
      });
    }

    r.presence({
      id: "pr-template",
      label: "Pull request template",
      max: 1,
      pattern: PATTERNS.pullRequestTemplate,
      inheritable: true,
      found: "Pull requests start from a template.",
      missing: {
        severity: "recommendation",
        title: "There is no pull request template",
        description: "No pull request template was found.",
        why: "A short checklist reminds contributors to explain the change and to run the tests.",
        fix: "Add .github/PULL_REQUEST_TEMPLATE.md with a summary, a link to the issue and a checklist.",
        docs: { label: "GitHub: Creating a pull request template", url: "https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository" },
      },
    });

    r.presence({
      id: "security-policy",
      label: "Security policy",
      max: 2,
      pattern: PATTERNS.security,
      inheritable: true,
      found: "Finders of a vulnerability know where to report it.",
      missing: {
        severity: "warning",
        title: "There is no security policy",
        description: "No SECURITY file was found.",
        why: "Somebody who finds a vulnerability has no private way to report it and may publish it instead.",
        fix: "Add SECURITY.md with the supported versions and a private contact, and turn on private vulnerability reporting.",
        docs: { label: "GitHub: Adding a security policy", url: "https://docs.github.com/en/code-security/getting-started/adding-a-security-policy-to-your-repository" },
      },
    });

    const updater = tree.find(PATTERNS.dependabot) ?? tree.find(PATTERNS.renovate);
    const { manifests, unsupported } = context.dependencies;
    if (updater) {
      r.check({ id: "dependency-updates", label: "Automatic dependency updates", max: 2, status: "pass", explanation: `${PATTERNS.dependabot.test(updater.path) ? "Dependabot" : "Renovate"} is configured in the repository.`, evidence: [r.file(updater.path)] });
    } else if (manifests.length === 0 && unsupported.length === 0 && workflows.length === 0) {
      r.check({ id: "dependency-updates", label: "Automatic dependency updates", max: 2, status: "not_applicable", explanation: "No dependency manifest and no workflow was found that could be kept up to date." });
    } else {
      r.check({ id: "dependency-updates", label: "Automatic dependency updates", max: 2, status: "fail", explanation: "No Dependabot or Renovate configuration was found in the repository." });
      r.finding({
        id: "dependency-updates",
        severity: "recommendation",
        title: "Dependency updates are not automated",
        description: "There is no .github/dependabot.yml and no Renovate configuration. Alerts switched on only in the repository settings cannot be seen from outside.",
        why: "Small, regular updates are easier to review than a big jump after a year, and security fixes arrive sooner.",
        fix: "Add .github/dependabot.yml for your package ecosystem and for github-actions.",
        docs: { label: "GitHub: Dependabot version updates", url: "https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/configuring-dependabot-version-updates" },
      });
    }

    r.presence({
      id: "codeowners",
      label: "Code owners",
      max: 1,
      pattern: PATTERNS.codeowners,
      found: "Reviews are requested from the right people automatically.",
      missing: {
        severity: "recommendation",
        title: "There is no CODEOWNERS file",
        description: "No CODEOWNERS file was found in the root, .github or docs folder.",
        why: "With more than one maintainer, it makes sure that changes reach somebody who knows the code.",
        fix: "Add .github/CODEOWNERS and list who looks after which folder. A project with one maintainer can do without it.",
        docs: { label: "GitHub: About code owners", url: "https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners" },
      },
    });
    return r.build();
  },
};
