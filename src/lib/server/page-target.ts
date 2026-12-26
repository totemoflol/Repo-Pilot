import "server-only";
import { ScanError } from "@/lib/errors";
import { validateTarget, type RepoTarget } from "@/lib/github/url";

export interface RepoPageProps {
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Reads the repository out of a page's address. Null when it cannot be one. */
export async function readPageTarget({ params, searchParams }: RepoPageProps): Promise<{ target: RepoTarget; fresh: boolean } | null> {
  const [{ owner, repo }, query] = await Promise.all([params, searchParams]);
  const ref = typeof query.ref === "string" && query.ref ? query.ref : undefined;
  try {
    const target = validateTarget({ owner: decodeURIComponent(owner), repo: decodeURIComponent(repo), ...(ref ? { ref } : {}) });
    return { target, fresh: query.fresh === "1" };
  } catch (error) {
    if (error instanceof ScanError || error instanceof URIError) return null;
    throw error;
  }
}
