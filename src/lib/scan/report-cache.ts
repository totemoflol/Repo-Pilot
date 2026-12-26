import type { RepoTarget } from "@/lib/github/url";
import type { Report } from "@/lib/report/schema";

/** Finished reports, in this process's memory. File contents are never kept. */
export class ReportCache {
  private readonly entries = new Map<string, { report: Report; expires: number }>();

  constructor(private readonly capacity = 200) {}

  // Owners and repositories ignore case on GitHub, branch names do not.
  private key = ({ owner, repo, ref }: RepoTarget) => `${owner}/${repo}`.toLowerCase() + `@${ref ?? ""}`;

  get(target: RepoTarget, now = Date.now()): Report | null {
    const key = this.key(target);
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expires <= now) {
      this.entries.delete(key);
      return null;
    }
    return entry.report;
  }

  set(target: RepoTarget, report: Report, ttlMs: number, now = Date.now()) {
    if (ttlMs <= 0) return;
    const key = this.key(target);
    this.entries.delete(key);
    this.entries.set(key, { report, expires: now + ttlMs });
    const oldest = this.entries.keys().next().value;
    if (this.entries.size > this.capacity && oldest !== undefined) this.entries.delete(oldest);
  }
}
