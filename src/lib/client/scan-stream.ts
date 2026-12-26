import type { RepoTarget } from "@/lib/github/url";
import { scanEventSchema, type ScanEvent } from "@/lib/scan/events";

type ErrorEvent = Extract<ScanEvent, { type: "error" }>;
const failure = (message: string): ErrorEvent => ({ type: "error", code: "NETWORK", message });

/** Splits a stream into lines, however the network cut it into pieces. */
export async function* readLines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = stream.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    yield* lines.filter(Boolean);
  }
  if (rest) yield rest;
}

/** Starts a scan and hands on what the server reports. It always ends with a report or an error. */
export async function streamScan(target: RepoTarget, fresh: boolean, signal: AbortSignal, onEvent: (event: ScanEvent) => void) {
  try {
    const response = await fetch("/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...target, fresh }),
      signal,
    });
    if (!response.body) return onEvent(failure("The server sent no answer."));
    for await (const line of readLines(response.body)) {
      const event = scanEventSchema.safeParse(JSON.parse(line));
      if (!event.success) return onEvent(failure("The server sent something this page does not understand. Try reloading it."));
      onEvent(event.data);
      if (event.data.type !== "stage") return;
    }
    onEvent(failure("The connection ended before the scan was finished."));
  } catch {
    if (!signal.aborted) onEvent(failure("The connection to the RepoPilot server was lost."));
  }
}
