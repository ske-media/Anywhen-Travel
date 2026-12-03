import type { ComponentType, ReactNode } from "react";
import { cn } from "./cn";

export interface BottomNavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

type LinkLike = ComponentType<{
  href: string;
  className?: string;
  children: ReactNode;
  "aria-current"?: "page";
  "aria-label"?: string;
}>;

/** Nav du bas en pilules ; onglet actif = pilule noire + rond citron + libellé (réf. 01). */
export function BottomNav({
  items,
  activeHref,
  label,
  LinkComponent,
  className,
}: {
  items: BottomNavItem[];
  activeHref: string;
  label: string;
  /** Composant de lien du framework (ex. `next/link`). Par défaut : `<a>`. */
  LinkComponent?: LinkLike;
  className?: string;
}) {
  const A: LinkLike = LinkComponent ?? ((p) => <a {...p} />);
  return (
    <nav aria-label={label} className={cn("flex items-center justify-center gap-1.5", className)}>
      {items.map((it) => {
        const active = it.href === activeHref;
        return (
          <A
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            aria-label={active ? undefined : it.label}
            className={cn(
              "flex h-14 items-center rounded-pill transition-colors duration-150 [&_svg]:size-5",
              active ? "gap-2.5 bg-ink pr-5 pl-1.5 text-white" : "w-14 justify-center bg-white text-ink hover:bg-white/85",
            )}
          >
            {active ? (
              <>
                <span className="grid size-11 place-items-center rounded-full bg-lime-400 text-on-lime" aria-hidden>
                  {it.icon}
                </span>
                <span className="text-[16px] font-medium">{it.label}</span>
              </>
            ) : (
              <span aria-hidden>{it.icon}</span>
            )}
          </A>
        );
      })}
    </nav>
  );
}
