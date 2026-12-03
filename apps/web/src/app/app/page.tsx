import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LIMITS } from "@anywhen/config";
import { PillButton } from "@anywhen/ui";
import { SearchForm } from "@/components/search/SearchForm";
import { Logo } from "@/components/Logo";
import { getClusterAirports, getSessionProfile } from "@/lib/data";

export default async function AppHome() {
  const t = await getTranslations("app.home");
  const tl = await getTranslations("landing");
  const tCities = await getTranslations("cities");
  const { supabase, user, profile } = await getSessionProfile();
  const cluster = profile?.home_cluster ?? "gva";
  const nearby = (await getClusterAirports(supabase, cluster))
    .filter((a) => !a.isHome)
    .slice(0, 4)
    .map((a) => (tCities.has(a.iata) ? tCities(a.iata) : a.city));
  const firstName = profile?.display_name?.trim().split(/\s+/)[0];
  return (
    <main className="aw-photo min-h-dvh pb-28" style={{ backgroundImage: "url(/images/moss-valley.jpg)" }}>
      <div className="mx-auto w-full max-w-[560px] px-5 pt-5">
        <header className="flex h-12 items-center justify-between">
          <Logo href="/app" />
          {!user && (
            <PillButton asChild variant="white" size="md">
              <Link href="/connexion">{tl("navLogin")}</Link>
            </PillButton>
          )}
        </header>
        <p className="mt-10 text-[15px] text-white/85">
          {user ? (firstName ? t("hello", { name: firstName }) : " ") : t("signedOutHint")}
        </p>
        <h1 className="mt-1 mb-7 font-display text-[40px] leading-[46px] font-light tracking-[-0.015em]">{t("title")}</h1>
        <SearchForm
          today={new Date().toISOString().slice(0, 10)}
          signedIn={Boolean(user)}
          anonLimit={LIMITS.anonymousSearchesPerDay}
          nearbyCities={nearby.join(", ")}
          defaults={{
            cluster,
            maxGroundMin: profile?.max_ground_min ?? 300,
            bags: profile?.bags ?? { cabin: 1, checked: 0 },
            nationalities: profile?.nationalities ?? [],
          }}
        />
      </div>
    </main>
  );
}
