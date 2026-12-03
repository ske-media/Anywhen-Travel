import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SearchConstraints } from "@anywhen/contracts";
import { search } from "@anywhen/engine";
import { ApiError } from "../api";
import { resolveDestination } from "./places";
import { loadSnapshot } from "./snapshot";
import type { SearchMeta } from "./store";

export interface RunSearchResult {
  id: string;
  token: string;
  count: number;
  /** Durées mesurées (ms) : chargement des données et calcul du moteur. */
  timing: { loadMs: number; engineMs: number };
}

/** Recherche « Je sais où » : charge le snapshot, lance le moteur pur, enregistre les résultats. */
export async function runSearch(
  supabase: SupabaseClient,
  constraints: SearchConstraints,
  rawQuery: string | null,
): Promise<RunSearchResult> {
  if (constraints.mode !== "known" || !constraints.destinations) {
    throw new ApiError("bad_request", "Seul le mode « Je sais où » est disponible pour l'instant.");
  }
  const d = constraints.destinations;
  const t0 = performance.now();
  const destAirports = await resolveDestination(supabase, d);
  if (destAirports.length === 0) throw new ApiError("bad_request", "Destination inconnue.");

  const { snapshot, demo } = await loadSnapshot(supabase, constraints, destAirports);
  const t1 = performance.now();

  // Le moteur reçoit la liste d'aéroports déjà résolue (ville, pays → aéroports).
  const out = search(snapshot, {
    ...constraints,
    destinations: { airports: destAirports.map((a) => a.iata), includeNearby: false },
  });
  const t2 = performance.now();

  const places: SearchMeta["places"] = {};
  for (const a of Object.values(snapshot.airports)) {
    places[a.iata] = { city: a.city, cityCode: a.cityCode, country: a.country };
  }
  const dest: SearchMeta["dest"] = d.cities?.[0]
    ? { type: "city", code: d.cities[0] }
    : d.countries?.[0]
      ? { type: "country", code: d.countries[0] }
      : d.airports?.[0]
        ? { type: "airport", code: d.airports[0] }
        : null;
  const meta: SearchMeta = { reference: out.reference, demo, places, dest };

  const { data, error } = await supabase.rpc("api_create_search", {
    p_mode: constraints.mode,
    p_raw_query: rawQuery,
    p_constraints: { ...constraints, _meta: meta },
    p_results: out.itineraries.map((it) => ({ itinerary: it, totalCents: it.cost.totalCents, dealScore: it.dealScore })),
  });
  if (error || !data) throw new Error(`api_create_search: ${error?.message ?? "réponse vide"}`);
  const { id, token } = data as { id: string; token: string };
  return { id, token, count: out.itineraries.length, timing: { loadMs: Math.round(t1 - t0), engineMs: Math.round(t2 - t1) } };
}
