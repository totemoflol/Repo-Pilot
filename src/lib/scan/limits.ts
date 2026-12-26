/** Everything that bounds the work and memory one scan may take. */
export const LIMITS = {
  treeBytes: 40_000_000,
  treeTimeoutMs: 25_000,
  fileBytes: 512_000,
  lockfileBytes: 5_000_000,
  totalContentBytes: 15_000_000,
  workflowFiles: 15,
  manifests: 6,
  dependenciesChecked: 60,
  parallelRequests: 8,
  scanTimeoutMs: 90_000,
} as const;

/** Days that "recent commit activity" covers. */
export const ACTIVITY_WINDOW_DAYS = 90;
