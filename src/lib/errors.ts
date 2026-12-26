export const SCAN_ERROR_CODES = [
  "INVALID_URL",
  "INVALID_REQUEST",
  "NOT_FOUND",
  "REF_NOT_FOUND",
  "EMPTY_REPOSITORY",
  "FORBIDDEN",
  "UNAVAILABLE_FOR_LEGAL_REASONS",
  "RATE_LIMITED",
  "TOO_MANY_SCANS",
  "BAD_SERVER_TOKEN",
  "TIMEOUT",
  "NETWORK",
  "TOO_LARGE",
  "UPSTREAM",
  "INTERNAL",
] as const;

export type ScanErrorCode = (typeof SCAN_ERROR_CODES)[number];

/** An error whose message is safe to show to the person running the scan. */
export class ScanError extends Error {
  constructor(
    readonly code: ScanErrorCode,
    message: string,
    /** ISO time after which trying again makes sense, when known. */
    readonly retryAt?: string,
  ) {
    super(message);
    this.name = "ScanError";
  }
}

export function toScanError(error: unknown): ScanError {
  if (error instanceof ScanError) return error;
  return new ScanError("INTERNAL", "Something went wrong inside RepoPilot. The scan was not completed.");
}
