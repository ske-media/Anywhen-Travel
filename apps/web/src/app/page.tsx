import Link from "next/link";
import { ArrowDown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PillButton } from "@anywhen/ui";
import { Logo } from "@/components/Logo";

/** Landing provisoire (Phase 0) dans l'esprit de la réf. 05 ; la version complète arrive en Phase 1. */
export default async function LandingPage() {
  const t = await getTranslations("landing");
  const tc = await getTranslations("common");
  return (
    <main
      className="relative flex min-h-dvh flex-col bg-cover bg-center"
      style={{ backgroundImage: "linear-gradient(rgba(6,20,28,.35), rgba(6,20,28,.55)), url(/images/island.jpg)" }}
    >
      <header className="mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-[1180px] items-center justify-between rounded-pill border border-glass-border bg-white/12 py-2 pr-2 pl-6 backdrop-blur-xl md:mt-8">
        <Logo />
        <nav aria-label={t("navLogin")} className="flex items-center gap-1">
          <Link href="/connexion" className="hidden h-11 items-center rounded-pill px-4 text-[15px] hover:bg-white/10 sm:inline-flex">
            {t("navLogin")}
          </Link>
          <PillButton asChild variant="white" size="md">
            <Link href="/app">{t("cta")}</Link>
          </PillButton>
        </nav>
      </header>

      <div className="mx-auto grid w-full max-w-[1180px] flex-1 content-end gap-8 px-5 pt-16 pb-10 md:grid-cols-[1.25fr_1fr] md:items-end md:px-8 md:pb-20">
        <h1 className="font-display text-[44px] leading-[1.04] font-normal tracking-[-0.02em] text-balance md:text-[72px] md:leading-[76px]">
          {t("title")}
        </h1>
        <div className="md:pb-2">
          <p className="max-w-[46ch] text-[17px] leading-7 text-white/90">{t("subtitle")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <PillButton asChild>
              <Link href="/inscription">{t("createAccount")}</Link>
            </PillButton>
            <a
              href="#suite"
              aria-label={t("scrollDown")}
              className="grid h-14 w-12 place-items-center rounded-pill border border-glass-border bg-white/12 backdrop-blur-xl hover:bg-white/20"
            >
              <ArrowDown className="size-5" aria-hidden />
            </a>
          </div>
        </div>
      </div>

      <footer id="suite" className="bg-bg px-5 py-8 text-[13px] leading-[18px] text-text-muted md:px-8">
        <div className="mx-auto flex max-w-[1180px] flex-wrap justify-between gap-x-8 gap-y-2">
          <p>{t("status")}</p>
          <p>
            {t("affiliate")} · {tc("photoCredit")}
          </p>
        </div>
      </footer>
    </main>
  );
}
