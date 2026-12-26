import { parse as parseYaml } from "yaml";

const TEST_COMMAND =
  /(?:^|[\s;&|(])(?:(?:python3? -m )?(?:pytest|unittest|tox|nox)\b|(?:cargo|go|dotnet|deno|bun|swift|flutter|dart|mix|sbt|lein|zig build|stack|cabal|bazel|gotestsum|composer|rake|make|just|task|hatch|ctest)(?: [^;&|\n]{0,80})?(?: |:)tests?\b|cargo nextest|gotestsum\b|ctest\b|make check\b|(?:\.\/)?(?:mvnw?|gradlew?)(?: [^;&|\n]{0,120})? (?:\w*:)*(?:test|verify|check|build|package|install)\b|(?:vendor\/bin\/)?(?:phpunit|pest)\b|(?:bundle exec )?(?:rspec|rake test|rake spec)\b|(?:npx |yarn |pnpm |bunx |pnpm exec |yarn run )?(?:vitest|jest|mocha|ava|tap|karma|cypress run|playwright test|c8|nyc|uvu)\b|node --test\b|(?:bash |sh )?\.?\/?(?:[\w.-]+\/)*(?:run[-_]?)?tests?\.(?:sh|py)\b|coverage run\b)/m;
const SCRIPT_CALL = /\b(?:npm|yarn|pnpm|bun)(?: (?:--?[\w-]+(?:[= ][\w./@*-]+)?))*(?: run(?:-script)?)?(?: --?[\w-]+)* ([\w:.-]+)/g;
/** Installing a test tool is not running it. */
const INSTALL = /\b(?:pip3?|pipx|uv|npm|yarn|pnpm|bun|poetry|cargo|gem|go|conda|brew|apt|apt-get|playwright)(?: pip| tool)? (?:install|add|i|get)\b[^;&|\n]*/g;
const NO_TEST = /no test specified/;

/** Whether shell text starts tests, following package.json scripts by name. */
export function runsTests(command: string, scripts: Record<string, string> = {}, depth = 0): boolean {
  const text = command.slice(0, 20_000).replace(/\\\r?\n\s*/g, " ").replace(/^\s*#.*$/gm, "").replace(INSTALL, "");
  if (NO_TEST.test(text)) return false;
  if (TEST_COMMAND.test(text)) return true;
  if (depth > 3) return false;
  for (const match of text.matchAll(SCRIPT_CALL)) {
    const name = match[1] === "t" || match[1] === "tst" ? "test" : (match[1] ?? "");
    const script = Object.hasOwn(scripts, name) ? scripts[name] : undefined;
    if (script !== undefined) {
      // A script called "test" is taken at its word unless it is npm's placeholder.
      if (/^test(?:$|:)/.test(name) ? !NO_TEST.test(script) : runsTests(script, scripts, depth + 1)) return true;
    } else if (/^test(?:$|:)/.test(name)) {
      return true;
    }
  }
  return false;
}

export interface CiSummary {
  runsTests: boolean;
  /** Hands work to a reusable workflow or a file that is not read. */
  delegates: boolean;
}

type Json = Record<string, unknown>;
const record = (value: unknown): Json => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {});

/** Reads a CI configuration as data. Throws on malformed YAML. */
export function readCi(path: string, text: string, scripts: Record<string, string>): CiSummary {
  if (path.startsWith(".github/workflows/")) {
    const jobs = Object.values(record(record(parseYaml(text)).jobs)).map(record);
    const steps = jobs.flatMap((job) => (Array.isArray(job.steps) ? job.steps.map(record) : []));
    return {
      runsTests: steps.some((step) => typeof step.run === "string" && runsTests(step.run, scripts)),
      delegates: jobs.some((job) => typeof job.uses === "string"),
    };
  }
  if (path === "Jenkinsfile") return { runsTests: runsTests(text.replace(/['"]/g, " "), scripts), delegates: false };
  const commands: string[] = [];
  const collect = (value: unknown, depth: number) => {
    if (depth > 12) return;
    if (typeof value === "string") commands.push(value);
    else if (Array.isArray(value)) value.forEach((item) => collect(item, depth + 1));
    else if (value && typeof value === "object") Object.values(value).forEach((item) => collect(item, depth + 1));
  };
  collect(parseYaml(text), 0);
  return { runsTests: commands.some((command) => runsTests(command, scripts)), delegates: false };
}
