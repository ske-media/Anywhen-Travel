import type { SseEvent } from "@anywhen/contracts";
import { errorResponse } from "@/lib/api";
import { getStoredSearch } from "@/lib/search/store";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/search/:id/stream — SSE (§11). Phase 1 : le lot initial du cache puis `done`.
 * La vérification live (result_update, budget) arrive en phase 2.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let search;
  try {
    search = await getStoredSearch(await createSupabaseServer(), id);
  } catch (e) {
    console.error("[api/stream]", e);
    return errorResponse("internal", "Erreur interne");
  }
  if (!search) return errorResponse("not_found", "Recherche introuvable.");

  const events: SseEvent[] = [
    { type: "results", searchId: id, results: search.results },
    { type: "done", searchId: id, reason: "complete" },
  ];
  const body = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
