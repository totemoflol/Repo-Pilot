import { ScanError } from "@/lib/errors";
import { LIMITS } from "@/lib/scan/limits";
import { attempt, type Fetched } from "./repository";
import type { GitHubClient } from "./client";
import { repoSchema, treeSchema } from "./schemas";

export interface FileEntry {
  path: string;
  size: number;
  symlink: boolean;
}

/** The list of files at one commit. */
export class FileTree {
  readonly files: readonly FileEntry[];
  private readonly byPath: Map<string, FileEntry>;

  constructor(
    files: readonly FileEntry[],
    /** GitHub cut the list short: a file that is not listed may still exist. */
    readonly truncated = false,
  ) {
    this.files = files;
    this.byPath = new Map(files.map((file) => [file.path, file]));
  }

  get(path: string) {
    return this.byPath.get(path);
  }

  find(pattern: RegExp) {
    return this.files.find((file) => pattern.test(file.path));
  }

  filter(pattern: RegExp) {
    return this.files.filter((file) => pattern.test(file.path));
  }
}

type RawTree = { tree: { path: string; mode: string; type: string; sha: string; size?: number }[] };

const toEntries = (raw: RawTree, prefix = ""): FileEntry[] =>
  raw.tree
    .filter((entry) => entry.type === "blob")
    .map((entry) => ({ path: prefix + entry.path, size: entry.size ?? 0, symlink: entry.mode === "120000" }));

export async function fetchTree(client: GitHubClient, owner: string, repo: string, sha: string): Promise<FileTree> {
  const base = `/repos/${owner}/${repo}/git/trees`;
  const limits = { maxBytes: LIMITS.treeBytes, timeoutMs: LIMITS.treeTimeoutMs };
  const { data } = await client.get(`${base}/${sha}?recursive=1`, treeSchema, limits);
  if (!data.truncated) return new FileTree(toEntries(data));

  // Huge repository. Read the folders that hold project files on their own, so
  // that a missing README is really missing and not just cut off.
  const { data: root } = await client.get(`${base}/${sha}`, treeSchema, limits);
  const entries = new Map(toEntries(data).map((file) => [file.path, file]));
  for (const file of toEntries(root)) entries.set(file.path, file);
  for (const folder of root.tree.filter((e) => e.type === "tree" && /^(\.github|docs)$/.test(e.path))) {
    const { data: sub } = await client.get(`${base}/${folder.sha}${folder.path === ".github" ? "?recursive=1" : ""}`, treeSchema, limits);
    for (const file of toEntries(sub, `${folder.path}/`)) entries.set(file.path, file);
  }
  return new FileTree([...entries.values()], true);
}

/**
 * An account's public ".github" repository supplies contributing guides,
 * templates and policies to all repositories that have none of their own.
 */
export async function fetchSharedDefaults(client: GitHubClient, owner: string, repo: string): Promise<Fetched<string[]>> {
  if (repo.toLowerCase() === ".github") return { ok: true, value: [] };
  return attempt(async () => {
    try {
      const { data: info } = await client.get(`/repos/${owner}/.github`, repoSchema);
      if (info.private) return [];
      const { data } = await client.get(`/repos/${owner}/.github/git/trees/${encodeURIComponent(info.default_branch)}?recursive=1`, treeSchema);
      return toEntries(data).map((file) => file.path);
    } catch (error) {
      if (error instanceof ScanError && (error.code === "NOT_FOUND" || error.code === "EMPTY_REPOSITORY")) return [];
      throw error;
    }
  });
}

/** Reads file contents within a budget. Contents live only as long as the scan. */
export class FileReader {
  private used = 0;
  private readonly cache = new Map<string, Promise<Fetched<string>>>();

  constructor(
    private readonly client: GitHubClient,
    private readonly location: { owner: string; repo: string; sha: string },
    private readonly tree: FileTree,
  ) {}

  read(path: string, maxBytes: number = LIMITS.fileBytes): Promise<Fetched<string>> {
    let pending = this.cache.get(path);
    if (!pending) {
      pending = this.load(path, maxBytes);
      this.cache.set(path, pending);
    }
    return pending;
  }

  private async load(path: string, maxBytes: number): Promise<Fetched<string>> {
    const entry = this.tree.get(path);
    if (!entry) return { ok: false, reason: `${path} is not in the repository.` };
    if (entry.symlink) return { ok: false, reason: `${path} is a symbolic link, which RepoPilot does not follow.` };
    if (entry.size > maxBytes) return { ok: false, reason: `${path} is too large to inspect (${Math.round(entry.size / 1024)} KB).` };
    if (this.used + entry.size > LIMITS.totalContentBytes) return { ok: false, reason: "The scan's limit for file contents was reached." };
    this.used += entry.size;
    const { owner, repo, sha } = this.location;
    return attempt(() => this.client.rawFile(owner, repo, sha, path, maxBytes));
  }
}
