import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handle } from "@/lib/api";
import { bookingUrl } from "@/lib/search/booking";
import { getStoredSearch } from "@/lib/search/store";
import { createSupabaseServer } from "@/lib/supabase/server";

const bodySchema = z.object({ searchId: z.string(), ticketId: z.string().min(1).max(200) });

/** POST /api/book/:id — journalise le clic sortant puis renvoie l'URL du partenaire (§11, §13.3). */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = bodySchema.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new ApiError("bad_request", "Requête invalide.");
    const supabase = await createSupabaseServer();
    const search = await getStoredSearch(supabase, body.data.searchId);
    const result = search?.results.find((r) => r.itinerary.id === id);
    const ticket = result?.itinerary.tickets.find((t) => t.id === body.data.ticketId);
    if (!search || !result || !ticket) throw new ApiError("not_found", "Billet introuvable.");

    const url = bookingUrl(result.itinerary, ticket, search.constraints.travelers.adults, process.env.TRAVELPAYOUTS_MARKER);
    if (!url) throw new ApiError("provider_unavailable", "Lien de réservation indisponible pour ce billet.");

    const { error } = await supabase.rpc("api_log_click", {
      p_search_id: search.id,
      p_partner: "aviasales",
      p_url: url,
      p_total_cents: ticket.priceCents,
    });
    // Le suivi ne doit jamais bloquer la réservation.
    if (error) console.error("[api/book] api_log_click", error.message);
    return NextResponse.json({ url, partner: "Aviasales" });
  });
}
