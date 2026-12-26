import type { RepoTarget } from "@/lib/github/url";

function path(page: "scan" | "report", { owner, repo, ref }: RepoTarget, extra: Record<string, string> = {}) {
  const query = new URLSearchParams({ ...(ref ? { ref } : {}), ...extra }).toString();
  return `/${page}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${query ? `?${query}` : ""}`;
}

export const scanPath = (target: RepoTarget, options: { fresh?: boolean } = {}) => path("scan", target, options.fresh ? { fresh: "1" } : {});
export const reportPath = (target: RepoTarget) => path("report", target);
