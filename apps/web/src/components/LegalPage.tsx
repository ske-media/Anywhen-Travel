import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { GlassPanel } from "@anywhen/ui";

/** Date de dernière révision des modèles légaux (à mettre à jour à chaque modification du texte). */
const LEGAL_UPDATED = "2026-12-03";

export type LegalDoc = "mentions" | "privacy" | "terms";

/** Corps commun des trois pages légales : le texte vient de l'i18n (`legal.<doc>`). */
export async function LegalPage({ doc }: { doc: LegalDoc }) {
  const t = await getTranslations("legal");
  const format = await getFormatter();
  const sections = t.raw(`${doc}.sections`) as { h: string; p: string[] }[];
  const updated = format.dateTime(new Date(`${LEGAL_UPDATED}T12:00:00Z`), {
    dateStyle: "long",
    timeZone: "UTC",
  });

  return (
    <article>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2 text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <h1 className="mt-4 font-display text-[40px] leading-[46px] font-light tracking-[-0.015em] text-balance">
        {t(`${doc}.title`)}
      </h1>
      <p className="mt-2 text-[13px] leading-[18px] text-text-muted">
        {t("updated", { date: updated })}
      </p>

      <p
        role="note"
        className="mt-6 flex items-start gap-3 rounded-lg border border-warning/35 bg-warning/12 px-4 py-3 text-warning"
      >
        <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
        <span>{t("banner")}</span>
      </p>

      <GlassPanel className="mt-6 px-6 py-7 md:px-10 md:py-10">
        <p className="max-w-[68ch] text-[16px] leading-7">{t(`${doc}.intro`)}</p>
        {sections.map((s, i) => (
          <section key={s.h} aria-labelledby={`s-${i}`} className="mt-9">
            <h2 id={`s-${i}`} className="font-display text-[20px] leading-[26px] font-medium">
              {i + 1}. {s.h}
            </h2>
            {s.p.map((p) => (
              <p key={p} className="mt-3 max-w-[68ch] text-[16px] leading-7 text-text/85">
                {p}
              </p>
            ))}
          </section>
        ))}
      </GlassPanel>
    </article>
  );
}
