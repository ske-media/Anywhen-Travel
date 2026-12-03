"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { BottomNav } from "@anywhen/ui";

export function AppNav() {
  const t = useTranslations("app.nav");
  const path = usePathname();
  const items = [
    { href: "/app", label: t("home"), icon: <House /> },
    { href: "/app/profil", label: t("profile"), icon: <UserRound /> },
  ];
  const active = path.startsWith("/app/profil") ? "/app/profil" : "/app";
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <BottomNav items={items} activeHref={active} label={t("label")} LinkComponent={Link} className="pointer-events-auto" />
    </div>
  );
}
