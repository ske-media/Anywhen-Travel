import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/Logo";

export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("legal");
  const links = [
    ["/mentions-legales", t("navMentions")],
    ["/confidentialite", t("navPrivacy")],
    ["/cgu", t("navTerms")],
  ] as const;
  return (
    <div className="aw-bg-night min-h-dvh">
      <div className="mx-auto w-full max-w-[860px] px-5 pt-5 pb-16 md:px-8">
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <Logo />
          <nav aria-label={t("navLabel")} className="-mx-2 flex flex-wrap">
            {links.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-11 items-center rounded-pill px-3 text-text-muted hover:bg-white/8 hover:text-text"
              >
                {label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mt-8">{children}</main>
      </div>
    </div>
  );
}
