import { z } from "zod";
import { apiErrorBodySchema } from "./errors";
import { searchResultSchema } from "./itinerary";

/** Événements SSE de GET /api/search/:id/stream (SPEC.md §11) */
export const sseEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("results"), searchId: z.string(), results: z.array(searchResultSchema) }),
  z.object({ type: z.literal("result_update"), searchId: z.string(), result: searchResultSchema }),
  z.object({ type: z.literal("result_new"), searchId: z.string(), result: searchResultSchema }),
  z.object({
    type: z.literal("budget"),
    searchId: z.string(),
    liveCallsUsed: z.number().int().min(0),
    liveCallsMax: z.number().int().min(0),
  }),
  z.object({
    type: z.literal("done"),
    searchId: z.string(),
    reason: z.enum(["budget_exhausted", "timeout", "complete"]),
  }),
  z.object({ type: z.literal("error"), searchId: z.string(), error: apiErrorBodySchema.shape.error }),
]);
export type SseEvent = z.infer<typeof sseEventSchema>;
