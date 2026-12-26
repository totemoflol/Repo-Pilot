import { ScanError } from "@/lib/errors";

export interface RepoTarget {
  owner: string;
  repo: string;
  /**
   * Everything after /tree/. A branch name may contain slashes, so this can be
   * "branch" or "branch/some/folder"; the repository's branch list decides.
   */
  ref?: string;
}

const OWNER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const REPO = /^[\w.-]{1,100}$/;
/** First path segments on github.com that are pages, not accounts. */
const RESERVED = new Set([
  "about", "apps", "codespaces", "collections", "contact", "customer-stories", "enterprise", "events", "explore",
  "features", "issues", "join", "login", "marketplace", "new", "notifications", "orgs", "pricing", "pulls", "search",
  "security", "settings", "site", "sponsors", "stars", "topics", "trending", "users",
]);

const invalid = (message: string) => new ScanError("INVALID_URL", message);

/** Git's own rules for ref names, as far as they matter for building a request path. */
export function isValidRef(ref: string): boolean {
  return (
    ref.length > 0 &&
    ref.length <= 255 &&
    !/[\u0000-\u0020\u007f~^:?*[\\]|\.\.|@\{|\/\/|\.$|\/$|^\/|^-/.test(ref) &&
    ref.split("/").every((part) => part !== "." && !part.startsWith(".") && !part.endsWith(".lock"))
  );
}

export function validateTarget(target: RepoTarget): RepoTarget {
  const { owner, repo, ref } = target;
  if (!OWNER.test(owner) || RESERVED.has(owner.toLowerCase())) {
    throw invalid(`“${owner.slice(0, 40)}” is not a GitHub account name.`);
  }
  if (!REPO.test(repo) || repo === "." || repo === "..") {
    throw invalid(`“${repo.slice(0, 100)}” is not a valid repository name.`);
  }
  if (ref !== undefined && !isValidRef(ref)) throw invalid("The branch name in this address is not valid.");
  return ref === undefined ? { owner, repo } : { owner, repo, ref };
}

/**
 * Reads what somebody typed or pasted: a github.com address, with or without
 * the protocol, or the short form owner/repository.
 */
export function parseRepoUrl(input: string): RepoTarget {
  const text = input.trim();
  if (!text) throw invalid("Enter a GitHub repository URL.");
  if (text.length > 500) throw invalid("This address is too long to be a GitHub repository URL.");

  const short = /^([^/\s:]+)\/([^/\s:]+)$/.exec(text);
  if (short?.[1] && short[2] && !short[1].includes(".")) {
    return validateTarget({ owner: short[1], repo: short[2].replace(/\.git$/i, "") });
  }

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    throw invalid("This is not a valid URL. Use https://github.com/owner/repository.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw invalid("Only http(s) addresses on github.com are supported.");
  }
  if (url.username || url.password || url.port || !/^(www\.)?github\.com$/i.test(url.hostname)) {
    throw invalid("Only repositories on github.com can be scanned.");
  }

  let parts: string[];
  try {
    parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    throw invalid("This address contains characters that cannot be read.");
  }
  const [owner, repo, page, ...rest] = parts;
  if (!owner || !repo) throw invalid("The address needs an owner and a repository: github.com/owner/repository.");
  const target: RepoTarget = { owner, repo: repo.replace(/\.git$/i, "") };
  if (page === undefined) return validateTarget(target);
  if (page === "tree" && rest.length > 0) return validateTarget({ ...target, ref: rest.join("/") });
  throw invalid("Use the address of the repository itself, or of a branch (github.com/owner/repository/tree/branch).");
}

export function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** The page of a file on GitHub, pinned to the commit that was scanned. */
export function blobUrl(owner: string, repo: string, sha: string, path: string): string {
  return `https://github.com/${owner}/${repo}/blob/${sha}/${encodePath(path)}`;
}
