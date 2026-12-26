import { FOREIGN_FOLDER, PATTERNS } from "@/lib/scan/key-files";
import { plural } from "@/lib/utils";
import { readCi } from "./ci-commands";
import { ResultBuilder } from "./result";
import type { AnalysisContext, Analyzer } from "./types";

const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|py|go|rs|java|kt|kts|scala|rb|php|cs|fs|swift|c|cc|cpp|cxx|h|hpp|m|mm|ex|exs|erl|hs|lua|luau|dart|zig|jl|r|pl|clj|elm|sh|sol)$/i;
const TEST_FILE =
  /(?:^|\/)(?:[^/]+[._-](?:test|tests|spec|specs|e2e)\.\w+|test_[^/]+\.\w+|tests?\.(?:[cm]?[jt]sx?|py|rb|php|go|rs|lua)|[^/]*[a-z\d](?:Tests?|Spec|IT)\.(?:java|kt|scala|cs|fs|swift|php|groovy))$/;
const TEST_FOLDER = /(?:^|\/)(?:tests?|__tests__|specs?|e2e|integration[-_]tests?|testing)\//i;

const FRAMEWORKS: Record<string, string> = {
  vitest: "Vitest", jest: "Jest", mocha: "Mocha", ava: "AVA", tap: "node-tap", jasmine: "Jasmine", karma: "Karma", uvu: "uvu", qunit: "QUnit", xo: "",
  "@playwright/test": "Playwright", cypress: "Cypress", "@testing-library/react": "Testing Library", "@web/test-runner": "Web Test Runner",
  pytest: "pytest", tox: "tox", nox: "nox", hypothesis: "Hypothesis",
  "github.com/stretchr/testify": "Testify", "github.com/onsi/ginkgo/v2": "Ginkgo", "github.com/onsi/ginkgo": "Ginkgo",
  proptest: "proptest", rstest: "rstest", criterion: "Criterion", quickcheck: "QuickCheck",
};

const frameworkFiles: [RegExp, string][] = [
  [/(?:^|\/)vitest\.config\.\w+$/, "Vitest"],
  [/(?:^|\/)jest\.config\.\w+$/, "Jest"],
  [/(?:^|\/)playwright\.config\.\w+$/, "Playwright"],
  [/(?:^|\/)cypress\.config\.\w+$/, "Cypress"],
  [/(?:^|\/)(?:pytest\.ini|conftest\.py)$/, "pytest"],
  [/^tox\.ini$/, "tox"],
  [/^phpunit\.xml(?:\.dist)?$/, "PHPUnit"],
  [/^\.rspec$/, "RSpec"],
];

/** Test files, and code inside test folders. */
export function findTests(context: AnalysisContext) {
  return context.tree.files.filter(
    ({ path }) => CODE.test(path) && !FOREIGN_FOLDER.test(path) && (TEST_FILE.test(path) || TEST_FOLDER.test(path)),
  );
}

export function detectFrameworks(context: AnalysisContext): { name: string; path: string }[] {
  const found = new Map<string, string>();
  for (const manifest of context.dependencies.manifests) {
    if (!manifest.parsed.ok) continue;
    for (const { name } of manifest.parsed.value.dependencies) {
      const framework = Object.hasOwn(FRAMEWORKS, name) ? FRAMEWORKS[name] : undefined;
      if (framework && !found.has(framework)) found.set(framework, manifest.path);
    }
    const script = manifest.parsed.value.scripts?.test ?? "";
    if (/\bnode (?:[^;&|]* )?--test\b/.test(script)) found.set("Node.js test runner", manifest.path);
    if (/\bbun test\b/.test(script)) found.set("Bun test runner", manifest.path);
  }
  for (const [pattern, name] of frameworkFiles) {
    const file = context.tree.files.find((entry) => pattern.test(entry.path) && !FOREIGN_FOLDER.test(entry.path));
    if (file && !found.has(name)) found.set(name, file.path);
  }
  // These languages bring their test runner along, so test files are proof enough.
  const go = context.tree.files.find((file) => /_test\.go$/.test(file.path) && !FOREIGN_FOLDER.test(file.path));
  if (go) found.set("go test", go.path);
  const rust = context.tree.files.find((file) => /(?:^|\/)tests\/[^/]+\.rs$/.test(file.path));
  if (rust) found.set("cargo test", rust.path);
  return [...found].map(([name, path]) => ({ name, path }));
}

export const testingAnalyzer: Analyzer = {
  id: "testing",
  label: "Testing and CI",
  weight: 20,
  analyze(context) {
    const r = new ResultBuilder("testing", context);
    const { tree, contents } = context;
    const code = tree.files.filter(({ path }) => CODE.test(path) && !FOREIGN_FOLDER.test(path));

    if (code.length === 0 && !tree.truncated) {
      for (const [id, label, max] of [["tests", "Test files", 8], ["framework", "Test framework", 4], ["ci-tests", "CI runs the tests", 8]] as const) {
        r.check({ id, label, max, status: "not_applicable", explanation: "The repository holds no source code RepoPilot knows, so there is nothing to test." });
      }
      return r.build();
    }

    const tests = findTests(context);
    // Rust keeps unit tests inside the source files, which are not read.
    const rustOnly = tests.length === 0 && code.filter((file) => file.path.endsWith(".rs")).length > code.length / 2;
    const unsure = tree.truncated
      ? "GitHub cut the file list short, and no tests were in the part it sent."
      : rustOnly ? "No test files were found, but Rust projects often keep tests inside source files, which RepoPilot does not read." : null;

    if (tests.length > 0) {
      const share = Math.round((tests.length / Math.max(code.length, 1)) * 100);
      const few = code.length >= 20 && share < 5;
      r.check({ id: "tests", label: "Test files", max: 8, earned: few ? 5 : 8, status: few ? "partial" : "pass", explanation: `${plural(tests.length, "test file")} found (${share}% of ${plural(code.length, "code file")}${few ? ", which is little" : ""}). RepoPilot does not run them, so it cannot say whether they pass.`, evidence: tests.slice(0, 4).map((f) => r.file(f.path)) });
    } else if (unsure) {
      r.check({ id: "tests", label: "Test files", max: 8, status: "unavailable", explanation: unsure });
    } else {
      r.check({ id: "tests", label: "Test files", max: 8, status: "fail", explanation: "No common test folder or test file name was found." });
      r.finding({
        id: "tests",
        severity: "critical",
        title: "No tests were found",
        description: `None of the ${plural(code.length, "code file")} follows a common naming pattern for tests, and there is no test folder.`,
        why: "Without tests, nobody can tell whether a change broke something, which makes contributions risky to accept.",
        fix: "Start with one test for the most important behaviour and add one for every bug you fix.",
      });
    }

    const frameworks = detectFrameworks(context);
    if (frameworks.length > 0) {
      r.check({ id: "framework", label: "Test framework", max: 4, status: "pass", explanation: `Detected: ${frameworks.map((f) => f.name).join(", ")}.`, evidence: frameworks.slice(0, 4).map((f) => r.file(f.path)) });
    } else if (tests.length > 0) {
      r.check({ id: "framework", label: "Test framework", max: 4, status: "unavailable", explanation: "Test files exist, but no framework RepoPilot knows was found in the manifests it can read." });
    } else {
      r.check({ id: "framework", label: "Test framework", max: 4, status: unsure ? "unavailable" : "fail", explanation: "No common test framework was found in the manifests or configuration files." });
    }

    const files = [...tree.filter(PATTERNS.workflow), ...tree.filter(PATTERNS.otherCi)].map((file) => file.path);
    const scripts = Object.assign({}, ...context.dependencies.manifests.map((m) => (m.parsed.ok ? m.parsed.value.scripts : {})).reverse()) as Record<string, string>;
    const testing: string[] = [];
    let unread = 0;
    let delegates = false;
    for (const path of files) {
      const content = contents.get(path);
      if (!content?.ok) {
        unread++;
        continue;
      }
      try {
        const summary = readCi(path, content.value, scripts);
        if (summary.runsTests) testing.push(path);
        delegates ||= summary.delegates;
      } catch {
        unread++;
      }
    }
    if (testing.length > 0) {
      r.check({ id: "ci-tests", label: "CI runs the tests", max: 8, status: "pass", explanation: "The CI configuration contains a command that runs tests. Its latest result was not looked up.", evidence: testing.slice(0, 4).map((path) => r.file(path)) });
    } else if (files.length === 0) {
      r.check({ id: "ci-tests", label: "CI runs the tests", max: 8, status: "fail", explanation: "No CI configuration was found, so nothing runs tests automatically." });
      if (tests.length > 0) {
        r.finding({
          id: "ci-tests",
          severity: "warning",
          title: "The tests do not run automatically",
          description: "The repository has tests, but no CI configuration that could run them.",
          why: "Tests that depend on somebody remembering them are skipped sooner or later.",
          fix: "Add a GitHub Actions workflow that runs the test command for every pull request.",
          docs: { label: "GitHub Actions: Building and testing", url: "https://docs.github.com/en/actions/use-cases-and-examples/building-and-testing" },
        });
      }
    } else if (unread > 0 || delegates) {
      const reason = delegates ? "some jobs are defined in a reusable workflow that is not read" : `${plural(unread, "CI file")} could not be read`;
      r.check({ id: "ci-tests", label: "CI runs the tests", max: 8, status: "unavailable", explanation: `No test command was found, but ${reason}.`, evidence: files.slice(0, 4).map((path) => r.file(path)) });
    } else {
      const evidence = files.slice(0, 4).map((path) => r.file(path));
      r.check({ id: "ci-tests", label: "CI runs the tests", max: 8, earned: 2, status: "partial", explanation: "CI is configured, but no test command RepoPilot knows was found in it.", evidence });
      r.finding({
        id: "ci-tests",
        severity: "warning",
        title: "CI does not seem to run tests",
        description: `RepoPilot read ${plural(files.length, "CI file")} and found no known test command. A command hidden in a script would not be recognised.`,
        why: "A green check mark suggests that a change was tested. Without tests in CI it says much less.",
        fix: "Add a step that runs the test command, for example “npm test” or “pytest”.",
        evidence,
      });
    }
    return r.build();
  },
};
