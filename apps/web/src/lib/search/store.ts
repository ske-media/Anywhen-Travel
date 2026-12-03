import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { searchConstraintsSchema, searchResultSchema, type SearchConstraints, type SearchResult } from "@anywhen/contracts";
import type { SearchReference } from "@anywhen/engine";
import { z } from "zod";
import { UUID_RE } from "../api";

/** Infos d'affichage rangées avec la recherche (dans `constraints._meta`). */
export interface SearchMeta {
  reference: SearchReference | null;
  /** Les prix viennent du jeu de démonstration. */
  demo: boolean;
  /** Aéroports cités : ville et pays pour l'affichage. */
  places: Record<string, { city: string; cityCode: string | null; country: string }>;
  /** Destination telle que choisie par l'utilisateur. */
  dest: { type: "city" | "airport" | "country"; code: string } | null;
}

export interface StoredSearch {
  id: string;
  rawQuery: string | null;
  constraints: SearchConstraints;
  meta: SearchMeta;
  createdAt: string;
  results: SearchResult[];
}

const COOKIE = "aw_searches";
const MAX_TOKENS = 12;
const tokensSchema = z.array(z.tuple([z.string().regex(UUID_RE), z.string().regex(UUID_RE)])).max(MAX_TOKENS);

async function readTokens(): Promise<[string, string][]> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return [];
  try {
    return tokensSchema.parse(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Garde le jeton d'une recherche anonyme dans un cookie httpOnly (jamais dans l'URL). */
export async function rememberSearchToken(id: string, token: string): Promise<void> {
  const list = [[id, token] as [string, string], ...(await readTokens()).filter(([i]) => i !== id)].slice(0, MAX_TOKENS);
  (await cookies()).set(COOKIE, JSON.stringify(list), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

/** Lit une recherche : son propriétaire connecté, ou le navigateur anonyme qui l'a lancée. */
export async function getStoredSearch(supabase: SupabaseClient, id: string): Promise<StoredSearch | null> {
  if (!UUID_RE.test(id)) return null;
  const token = (await readTokens()).find(([i]) => i === id)?.[1] ?? null;
  const { data, error } = await supabase.rpc("api_get_search", { p_id: id, p_token: token });
  if (error) throw new Error(`api_get_search: ${error.message}`);
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const { _meta, ...rawConstraints } = (row.constraints ?? {}) as Record<string, unknown>;
  const constraints = searchConstraintsSchema.safeParse(rawConstraints);
  const results = z.array(searchResultSchema).safeParse(row.results);
  if (!constraints.success || !results.success) return null;
  const meta = (_meta ?? {}) as Partial<SearchMeta>;
  return {
    id,
    rawQuery: (row.rawQuery as string | null) ?? null,
    constraints: constraints.data,
    meta: { reference: meta.reference ?? null, demo: meta.demo === true, places: meta.places ?? {}, dest: meta.dest ?? null },
    createdAt: String(row.createdAt),
    results: results.data,
  };
}
