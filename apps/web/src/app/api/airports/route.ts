import { NextResponse } from "next/server";
import { getLocale, getMessages } from "next-intl/server";
import { handle } from "@/lib/api";
import { suggestPlaces } from "@/lib/search/places";
import { createSupabaseServer } from "@/lib/supabase/server";

/** GET /api/airports?q= — autocomplétion de lieux (§11), publique. */
export function GET(req: Request) {
  return handle(async () => {
    const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
    const [supabase, locale, messages] = await Promise.all([createSupabaseServer(), getLocale(), getMessages()]);
    const cities = (messages.cities ?? {}) as Record<string, string>;
    const items = await suggestPlaces(supabase, q, locale, cities);
    return NextResponse.json({ items }, { headers: { "Cache-Control": "private, max-age=300" } });
  });
}
