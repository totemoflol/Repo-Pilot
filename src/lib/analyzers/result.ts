import { blobUrl } from "@/lib/github/url";
import type { CategoryId, Check, Evidence, Finding } from "@/lib/report/schema";
import { pickFile } from "@/lib/scan/key-files";
import type { AnalysisContext, AnalyzerResult } from "./types";

type CheckInput = Omit<Check, "evidence" | "earned" | "max"> & { earned?: number; max?: number; evidence?: Evidence[] };
type FindingInput = Omit<Finding, "category" | "evidence"> & { evidence?: Evidence[] };

interface PresenceInput {
  id: string;
  label: string;
  max: number;
  pattern: RegExp;
  found: string;
  missing: Omit<FindingInput, "id">;
  /** GitHub takes this file from the account's ".github" repository when the project has none. */
  inheritable?: boolean;
}

/** Collects one analyzer's checks and findings. */
export class ResultBuilder {
  private readonly checks: Check[] = [];
  private readonly findings: Finding[] = [];

  constructor(
    private readonly category: CategoryId,
    private readonly context: AnalysisContext,
  ) {}

  file(path: string): Evidence {
    const { repo, ref } = this.context;
    return { label: path, url: blobUrl(repo.owner, repo.name, ref.sha, path) };
  }

  page(label: string, path: string): Evidence {
    const { repo } = this.context;
    return { label, url: `https://github.com/${repo.owner}/${repo.name}${path}` };
  }

  /** `earned` defaults to all points for a pass and none otherwise. */
  check(input: CheckInput) {
    const max = input.max ?? 0;
    this.checks.push({ ...input, max, earned: input.earned ?? (input.status === "pass" ? max : 0), evidence: input.evidence ?? [] });
  }

  finding(input: FindingInput) {
    this.findings.push({ ...input, category: this.category, evidence: input.evidence ?? [] });
  }

  /** A check that only asks whether a file is there. Returns the project's own file. */
  presence({ id, label, max, pattern, found, missing, inheritable = false }: PresenceInput): string | null {
    const { tree, sharedDefaults, repo } = this.context;
    const path = pickFile(tree, pattern);
    if (path) {
      this.check({ id, label, max, status: "pass", explanation: found, evidence: [this.file(path)] });
      return path;
    }
    if (inheritable && !sharedDefaults.ok) {
      this.check({
        id, label, max, status: "unavailable",
        explanation: `Not in this repository. Whether ${repo.owner} supplies one for all repositories could not be checked: ${sharedDefaults.reason}`,
      });
      return null;
    }
    const shared = inheritable && sharedDefaults.ok ? sharedDefaults.value.find((file) => pattern.test(file)) : undefined;
    if (shared) {
      this.check({
        id, label, max, status: "pass",
        explanation: `Inherited from ${repo.owner}'s shared .github repository.`,
        evidence: [{ label: `${repo.owner}/.github: ${shared}`, url: blobUrl(repo.owner, ".github", "HEAD", shared) }],
      });
      return null;
    }
    this.check({ id, label, max, status: "fail", explanation: missing.description });
    this.finding({ id, ...missing });
    return null;
  }

  build(): AnalyzerResult {
    return { checks: this.checks, findings: this.findings };
  }
}
