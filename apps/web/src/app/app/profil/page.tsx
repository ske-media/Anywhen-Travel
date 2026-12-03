import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@anywhen/ui";
import { SignOutButton } from "@/components/SignOutButton";
import { getSessionProfile } from "@/lib/data";
import { formatDuration } from "@/lib/format";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-3.5 last:border-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium">{value}</dd>
    </div>
  );
}

export default async function ProfilePage() {
  const { user, profile } = await getSessionProfile();
  if (!user || !profile) redirect("/connexion?suite=/app/profil");
  const t = await getTranslations("app.profile");
  const locale = await getLocale();
  const regions = new Intl.DisplayNames([locale], { type: "region" });
  const planLabel = { free: t("planFree"), pro: t("planPro"), business: t("planBusiness") }[profile.plan];

  return (
    <main className="aw-bg-night min-h-dvh pb-28">
      <div className="mx-auto w-full max-w-[560px] px-5 pt-8">
        <h1 className="font-display text-[34px] leading-10 font-light">{t("title")}</h1>

        <section aria-labelledby="p-account" className="mt-7 rounded-xl border border-glass-border bg-bg-elevated px-5 py-2">
          <h2 id="p-account" className="sr-only">
            {t("account")}
          </h2>
          <dl>
            <Row label={t("displayName")} value={profile.display_name || t("none")} />
            <Row label={t("email")} value={user.email} />
            <Row label={t("plan")} value={<Badge tone={profile.plan === "free" ? "neutral" : "good"}>{planLabel}</Badge>} />
            <Row label={t("currency")} value={profile.currency} />
          </dl>
        </section>
        <p className="mt-2 px-1 text-[13px] leading-[18px] text-text-faint">{t("planNote")}</p>

        <section aria-labelledby="p-travel" className="mt-7">
          <h2 id="p-travel" className="mb-2.5 font-display text-[20px] leading-[26px] font-medium">
            {t("travel")}
          </h2>
          <div className="rounded-xl border border-glass-border bg-bg-elevated px-5 py-2">
            <dl>
              <Row label={t("maxGround")} value={formatDuration(profile.max_ground_min)} />
              <Row label={t("bags")} value={t("bagsValue", { cabin: profile.bags.cabin, checked: profile.bags.checked })} />
              <Row
                label={t("nationalities")}
                value={profile.nationalities.length ? profile.nationalities.map((c) => regions.of(c) ?? c).join(", ") : t("none")}
              />
            </dl>
          </div>
          <Link
            href="/bienvenue"
            className="mt-3 flex min-h-14 items-center justify-between gap-3 rounded-pill border border-glass-border px-6 font-medium hover:bg-white/5"
          >
            {t("editTravel")}
            <ChevronRight className="size-5 shrink-0" aria-hidden />
          </Link>
        </section>

        <div className="mt-10">
          <SignOutButton label={t("signOut")} />
        </div>
      </div>
    </main>
  );
}
