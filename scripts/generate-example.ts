import { mkdirSync, writeFileSync } from "node:fs";
import { toMarkdown } from "@/lib/report/markdown";
import { runScan } from "@/lib/scan/run-scan";
import { fakeFetch } from "../tests/fixtures/fake-fetch";
import { FIXTURE_NOW, middling } from "../tests/fixtures/repositories";

/** Runs the real scan over an invented repository, for the preview on the landing page and in the docs. */
const report = await runScan({ owner: middling.owner, repo: middling.name }, { fetch: fakeFetch().fetch, now: FIXTURE_NOW });
writeFileSync("src/data/example-report.json", `${JSON.stringify(report, null, 2)}\n`);
mkdirSync("docs", { recursive: true });
writeFileSync(
  "docs/example-report.md",
  `<!-- Written by "npm run example" from an invented test repository (tests/fixtures/repositories.ts). Not a real project. -->\n\n${toMarkdown(report)}`,
);
console.log(`Example written: ${report.score.overall} / 100, ${report.findings.length} findings`);
