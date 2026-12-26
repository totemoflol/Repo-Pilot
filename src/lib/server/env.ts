import "server-only";

function positive(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** Read per request, on the server only. */
export const serverEnv = () => ({
  githubToken: process.env.GITHUB_TOKEN?.trim() || undefined,
  scansPerMinute: positive("SCAN_RATE_LIMIT_PER_MINUTE", 10),
  cacheTtlMs: positive("REPORT_CACHE_TTL_SECONDS", 600) * 1000,
});
