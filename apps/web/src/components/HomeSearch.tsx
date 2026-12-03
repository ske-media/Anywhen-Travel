"use client";

import { useState } from "react";
import { Building2, MountainSnow, Search, SlidersHorizontal, Snowflake, Sun, TreePalm, Waves } from "lucide-react";
import { useTranslations } from "next-intl";
import { CategoryChip, GlassPanel } from "@anywhen/ui";

const MODES = ["modeKnown", "modeExplore", "modeStopover"] as const;
const TAGS = [
  { key: "tagSun", Icon: Sun },
  { key: "tagCity", Icon: Building2 },
  { key: "tagNature", Icon: MountainSnow },
  { key: "tagBeach", Icon: Waves },
  { key: "tagSnow", Icon: Snowflake },
] as const;

/** Accueil de recherche (réf. 01). Phase 0 : la saisie est en place, le moteur arrive en Phase 1. */
export function HomeSearch() {
  const t = useTranslations("app.home");
  const [mode, setMode] = useState<(typeof MODES)[number]>("modeKnown");
  const [tags, setTags] = useState<string[]>([]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex h-14 items-center gap-3 rounded-pill bg-white pr-1.5 pl-5 text-ink">
        <Search className="size-5 shrink-0 opacity-60" aria-hidden />
        <input
          type="search"
          aria-label={t("searchLabel")}
          aria-describedby="home-coming"
          placeholder={t("searchPlaceholder")}
          disabled
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-ink/55 disabled:cursor-not-allowed"
        />
        <button
          type="button"
          disabled
          aria-label={t("filters")}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-lime-400 text-on-lime disabled:cursor-not-allowed"
        >
          <SlidersHorizontal className="size-5" aria-hidden />
        </button>
      </div>

      <div role="group" aria-label={t("modesLabel")} className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {MODES.map((m) => (
          <CategoryChip key={m} active={mode === m} onClick={() => setMode(m)} icon={m === "modeExplore" ? <TreePalm /> : undefined}>
            {t(m)}
          </CategoryChip>
        ))}
      </div>

      <div role="group" aria-label={t("tagsLabel")} className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {TAGS.map(({ key, Icon }) => (
          <CategoryChip
            key={key}
            icon={<Icon />}
            active={tags.includes(key)}
            onClick={() => setTags((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]))}
          >
            {t(key)}
          </CategoryChip>
        ))}
      </div>

      <GlassPanel id="home-coming" className="mt-2 p-6">
        <h2 className="font-display text-[20px] leading-[26px] font-medium">{t("comingTitle")}</h2>
        <p className="mt-2 text-text-muted">{t("comingBody")}</p>
      </GlassPanel>
    </div>
  );
}
