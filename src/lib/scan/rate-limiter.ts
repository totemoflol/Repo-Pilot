/** Counts scans per client in a sliding minute. One process only; see the README for several. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly windowMs = 60_000) {}

  /** Null when allowed, otherwise the time (ms) at which the next try will be. */
  take(client: string, limit: number, now = Date.now()): number | null {
    const recent = (this.hits.get(client) ?? []).filter((time) => time > now - this.windowMs);
    if (recent.length >= limit) {
      this.hits.set(client, recent);
      return (recent[0] ?? now) + this.windowMs;
    }
    recent.push(now);
    this.hits.set(client, recent);
    if (this.hits.size > 5_000) {
      for (const [key, times] of this.hits) if ((times.at(-1) ?? 0) <= now - this.windowMs) this.hits.delete(key);
    }
    return null;
  }
}
