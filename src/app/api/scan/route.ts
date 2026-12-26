import { z } from "zod";
import { ScanError, toScanError } from "@/lib/errors";
import { parseRepoUrl, validateTarget, type RepoTarget } from "@/lib/github/url";
import type { ScanEvent } from "@/lib/scan/events";
import { RateLimiter } from "@/lib/scan/rate-limiter";
import { ReportCache } from "@/lib/scan/report-cache";
import { runScan } from "@/lib/scan/run-scan";
import { serverEnv } from "@/lib/server/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BODY_BYTES = 2_048;
const EVERYONE = "*";

const bodySchema = z.union([
  z.strictObject({ url: z.string().max(500), fresh: z.boolean().optional() }),
  z.strictObject({ owner: z.string().max(100), repo: z.string().max(100), ref: z.string().max(255).optional(), fresh: z.boolean().optional() }),
]);

const cache = new ReportCache();
const limiter = new RateLimiter();

const STATUS: Partial<Record<ScanError["code"], number>> = { INVALID_URL: 400, INVALID_REQUEST: 400, TOO_MANY_SCANS: 429 };

function errorEvent(error: ScanError): ScanEvent {
  return { type: "error", code: error.code, message: error.message, ...(error.retryAt ? { retryAt: error.retryAt } : {}) };
}

async function readTarget(request: Request): Promise<{ target: RepoTarget; fresh: boolean }> {
  const bad = new ScanError("INVALID_REQUEST", "The request could not be understood.");
  // Asking for JSON keeps other websites from starting scans through a visitor's browser.
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw bad;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw bad;
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw bad;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw bad;
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) throw bad;
  const { fresh = false, ...body } = parsed.data;
  return { target: "url" in body ? parseRepoUrl(body.url) : validateTarget(body), fresh };
}

/** Runs a scan and streams its progress as one JSON object per line. */
export async function POST(request: Request): Promise<Response> {
  const env = serverEnv();
  let target: RepoTarget;
  let cached = null;
  try {
    const input = await readTarget(request);
    target = input.target;
    if (!input.fresh) cached = cache.get(target);
    if (!cached) {
      const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || "local";
      // The header can be forged without a proxy in front, so there is a limit for all together as well.
      const next = limiter.take(client, env.scansPerMinute) ?? limiter.take(EVERYONE, env.scansPerMinute * 10);
      if (next) throw new ScanError("TOO_MANY_SCANS", "Too many scans were started in the last minute.", new Date(next).toISOString());
    }
  } catch (error) {
    const failure = toScanError(error);
    return Response.json(errorEvent(failure), { status: STATUS[failure.code] ?? 500, headers: { "cache-control": "no-store" } });
  }

  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort(), { once: true });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ScanEvent) => {
        if (!stop.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const report = cached ?? (await runScan(target, { token: env.githubToken, signal: stop.signal, onEvent: send }));
        if (!cached) cache.set(target, report, env.cacheTtlMs);
        send({ type: "report", report, cached: Boolean(cached) });
      } catch (error) {
        if (!stop.signal.aborted) {
          const failure = toScanError(error);
          if (failure.code === "INTERNAL") console.error("Scan failed", error);
          send(errorEvent(failure));
        }
      }
      if (!stop.signal.aborted) controller.close();
    },
    cancel: () => stop.abort(),
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
