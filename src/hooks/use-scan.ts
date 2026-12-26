"use client";

import { useCallback, useEffect, useState } from "react";
import { streamScan } from "@/lib/client/scan-stream";
import type { RepoTarget } from "@/lib/github/url";
import type { Report } from "@/lib/report/schema";
import type { ScanEvent, StageId, StageStatus } from "@/lib/scan/events";

export interface StageState {
  status: StageStatus;
  detail?: string;
  startedAt: number;
  /** Measured from the server's events. */
  seconds?: number;
}

export interface ScanState {
  stages: Partial<Record<StageId, StageState>>;
  error: Extract<ScanEvent, { type: "error" }> | null;
  report: Report | null;
}

const idle: ScanState = { stages: {}, error: null, report: null };

function next(state: ScanState, event: ScanEvent, now: number): ScanState {
  if (event.type === "report") return { ...state, report: event.report };
  if (event.type === "error") return { ...state, error: event };
  const startedAt = event.status === "running" ? now : (state.stages[event.id]?.startedAt ?? now);
  const stage: StageState = {
    status: event.status,
    detail: event.detail,
    startedAt,
    ...(event.status === "running" ? {} : { seconds: (now - startedAt) / 1000 }),
  };
  return { ...state, stages: { ...state.stages, [event.id]: stage } };
}

/** Runs a scan while the component is mounted. Leaving the page stops it on the server too. */
export function useScan({ owner, repo, ref }: RepoTarget, fresh: boolean) {
  const [state, setState] = useState(idle);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    // Delayed by a tick, so that React's double mount in development starts one scan and not two.
    const timer = setTimeout(() => {
      void streamScan({ owner, repo, ...(ref ? { ref } : {}) }, fresh, abort.signal, (event) => {
        const now = performance.now();
        setState((current) => next(current, event, now));
      });
    }, 0);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [owner, repo, ref, fresh, round]);

  const retry = useCallback(() => {
    setState(idle);
    setRound((value) => value + 1);
  }, []);
  return { ...state, retry };
}
