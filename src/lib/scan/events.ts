import { z } from "zod";
import { SCAN_ERROR_CODES } from "@/lib/errors";
import { reportSchema } from "@/lib/report/schema";

export const STAGES = [
  { id: "repository", label: "Find the repository" },
  { id: "files", label: "List its files" },
  { id: "activity", label: "Look at commits, releases and pull requests" },
  { id: "contents", label: "Read the key files" },
  { id: "dependencies", label: "Ask package registries and advisory databases" },
  { id: "analysis", label: "Run the analyzers" },
  { id: "report", label: "Work out the score" },
] as const;

const stageIds = STAGES.map((stage) => stage.id) as [StageId, ...StageId[]];
export type StageId = (typeof STAGES)[number]["id"];

/** What the server reports while a scan runs, one JSON object per line. */
export const scanEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("stage"),
    id: z.enum(stageIds),
    /** partial = finished, but some information could not be obtained. */
    status: z.enum(["running", "done", "partial", "failed"]),
    detail: z.string().optional(),
  }),
  z.object({ type: z.literal("report"), report: reportSchema, cached: z.boolean() }),
  z.object({ type: z.literal("error"), code: z.enum(SCAN_ERROR_CODES), message: z.string(), retryAt: z.string().optional() }),
]);
export type ScanEvent = z.infer<typeof scanEventSchema>;
export type StageStatus = Extract<ScanEvent, { type: "stage" }>["status"];
