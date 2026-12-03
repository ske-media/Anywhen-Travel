import { NextResponse } from "next/server";
import { ApiError, handle } from "@/lib/api";
import { getStoredSearch } from "@/lib/search/store";
import { createSupabaseServer } from "@/lib/supabase/server";

/** GET /api/search/:id — état et résultats courants (§11). */
export function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const search = await getStoredSearch(await createSupabaseServer(), id);
    if (!search) throw new ApiError("not_found", "Recherche introuvable.");
    return NextResponse.json({
      searchId: search.id,
      status: "done",
      constraints: search.constraints,
      meta: search.meta,
      createdAt: search.createdAt,
      results: search.results,
    });
  });
}
