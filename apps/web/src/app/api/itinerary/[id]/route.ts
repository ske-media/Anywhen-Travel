import { NextResponse } from "next/server";
import { ApiError, handle } from "@/lib/api";
import { loadRouteHistory } from "@/lib/search/history";
import { getStoredSearch } from "@/lib/search/store";
import { createSupabaseServer } from "@/lib/supabase/server";

/** GET /api/itinerary/:id?search=<searchId> — détail d'un itinéraire avec l'historique de prix de la route (§11). */
export function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const searchId = new URL(req.url).searchParams.get("search") ?? "";
    const supabase = await createSupabaseServer();
    const search = await getStoredSearch(supabase, searchId);
    const result = search?.results.find((r) => r.itinerary.id === id);
    if (!search || !result) throw new ApiError("not_found", "Itinéraire introuvable.");
    const history = await loadRouteHistory(supabase, result.itinerary, search.constraints.cabin);
    return NextResponse.json({ searchId, result, reference: search.meta.reference, history });
  });
}
