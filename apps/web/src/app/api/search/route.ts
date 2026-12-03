import { NextResponse } from "next/server";
import { z } from "zod";
import { LIMITS } from "@anywhen/config";
import { searchConstraintsSchema } from "@anywhen/contracts";
import { ApiError, clientFingerprint, handle } from "@/lib/api";
import { runSearch } from "@/lib/search/run";
import { rememberSearchToken } from "@/lib/search/store";
import { createSupabaseServer } from "@/lib/supabase/server";

const bodySchema = z.object({
  constraints: searchConstraintsSchema,
  rawQuery: z.string().max(500).optional(),
});

/** Fenêtre de départ maximale d'une recherche (jours) : borne le volume de prix chargé. */
const MAX_WINDOW_DAYS = 120;
const SIGNED_IN_SEARCHES_PER_HOUR = 120;

/** POST /api/search — lance une recherche et renvoie `{ searchId }` (§11). */
export function POST(req: Request) {
  return handle(async () => {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new ApiError("bad_request", "Recherche invalide.", z.treeifyError(parsed.error));
    const { constraints, rawQuery } = parsed.data;
    const span = (Date.parse(constraints.dates.departTo) - Date.parse(constraints.dates.departFrom)) / 86_400_000;
    if (span > MAX_WINDOW_DAYS) throw new ApiError("bad_request", `Fenêtre de départ limitée à ${MAX_WINDOW_DAYS} jours.`);

    const supabase = await createSupabaseServer();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Limitation de débit (§11, §13.1). Hors production, on ne bride pas le développement.
    if (process.env.NODE_ENV === "production") {
      const { data: ok } = user
        ? await supabase.rpc("api_rate_hit", {
            p_key: `search:user:${user.id}`,
            p_limit: SIGNED_IN_SEARCHES_PER_HOUR,
            p_window_seconds: 3600,
          })
        : await supabase.rpc("api_rate_hit", {
            p_key: `search:anon:${clientFingerprint(req)}`,
            p_limit: LIMITS.anonymousSearchesPerDay,
            p_window_seconds: 86_400,
          });
      if (ok === false) {
        throw new ApiError("rate_limited", user ? "Trop de recherches, réessaie plus tard." : "Limite de recherches sans compte atteinte.", {
          anonymous: !user,
        });
      }
    }

    const result = await runSearch(supabase, constraints, rawQuery ?? null);
    if (!user) await rememberSearchToken(result.id, result.token);
    return NextResponse.json(
      { searchId: result.id, count: result.count },
      { headers: { "Server-Timing": `load;dur=${result.timing.loadMs}, engine;dur=${result.timing.engineMs}` } },
    );
  });
}
