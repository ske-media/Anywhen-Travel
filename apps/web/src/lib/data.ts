import type { SupabaseClient, User } from "@supabase/supabase-js";
import { PROFILE_COLUMNS, profileRowSchema, type ClusterAirport, type ProfileRow } from "./profile";
import { createSupabaseServer } from "./supabase/server";

export async function getSessionProfile(): Promise<{
  supabase: SupabaseClient;
  user: User | null;
  profile: ProfileRow | null;
}> {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("user_id", user.id).maybeSingle();
  return { supabase, user, profile: profileRowSchema.parse(data ?? {}) };
}

/** Aéroports du cluster et leurs trajets sol depuis l'aéroport principal (lecture publique). */
export async function getClusterAirports(supabase: SupabaseClient, clusterId: string): Promise<ClusterAirport[]> {
  const [{ data: cluster }, { data: members }] = await Promise.all([
    supabase.from("clusters").select("home_iata").eq("id", clusterId).maybeSingle(),
    supabase.from("cluster_airports").select("iata").eq("cluster_id", clusterId),
  ]);
  const home = (cluster?.home_iata as string | undefined)?.trim();
  const codes = (members ?? []).map((m) => String(m.iata).trim());
  if (!home || codes.length === 0) return [];

  const [{ data: airports }, { data: links }] = await Promise.all([
    supabase.from("airports").select("iata,name,city").in("iata", codes),
    supabase.from("ground_links").select("to_code,mode,duration_min").eq("from_code", home).in("to_code", codes),
  ]);

  const out: ClusterAirport[] = (airports ?? []).map((a) => {
    const iata = String(a.iata).trim();
    const ground: ClusterAirport["ground"] = {};
    for (const l of links ?? []) {
      if (String(l.to_code).trim() !== iata) continue;
      const mode = l.mode as keyof ClusterAirport["ground"];
      const d = Number(l.duration_min);
      if (ground[mode] == null || d < ground[mode]) ground[mode] = d;
    }
    return { iata, name: String(a.name), city: String(a.city), isHome: iata === home, ground };
  });
  const fastest = (a: ClusterAirport) => (a.isHome ? -1 : Math.min(...Object.values(a.ground), Infinity));
  return out.sort((a, b) => fastest(a) - fastest(b));
}
