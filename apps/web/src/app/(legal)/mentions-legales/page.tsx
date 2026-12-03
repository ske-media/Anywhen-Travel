import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/LegalPage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.mentions");
  return { title: `${t("title")} — Anywhen`, description: t("metaDescription") };
}

export default function Page() {
  return <LegalPage doc="mentions" />;
}
