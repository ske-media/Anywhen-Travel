import type { ReactNode } from "react";
import { Bed, Car, Plane, TrainFront, BusFront } from "lucide-react";
import { cn } from "./cn";

export interface TimelineItem {
  id: string;
  kind: "flight" | "ground" | "stay";
  /** Pour `ground` : choisit l'icône. */
  mode?: "train" | "bus" | "car" | "shuttle";
  /** Heure ou date courte, ex. « 09:00 ». */
  time: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  /** Contenu à droite (menu, badge…). */
  trailing?: ReactNode;
}

function KindIcon({ item }: { item: TimelineItem }) {
  const c = "size-5";
  if (item.kind === "flight") return <Plane className={cn(c, "rotate-45")} aria-hidden />;
  if (item.kind === "stay") return <Bed className={c} aria-hidden />;
  if (item.mode === "train") return <TrainFront className={c} aria-hidden />;
  if (item.mode === "car") return <Car className={c} aria-hidden />;
  return <BusFront className={c} aria-hidden />;
}

/** Frise verticale du voyage : vols, trajets sol, escales (réf. 02). */
export function TripTimeline({
  items,
  tone = "dark",
  className,
}: {
  items: TimelineItem[];
  tone?: "dark" | "light";
  className?: string;
}) {
  return (
    <ol className={cn("relative flex flex-col gap-2.5", className)}>
      {items.map((it, i) => {
        const stay = it.kind === "stay";
        return (
          <li key={it.id} className="relative flex items-stretch gap-3 pl-6">
            <span
              aria-hidden
              className={cn(
                "absolute top-1/2 left-1.5 size-2.5 -translate-y-1/2 rounded-full",
                it.kind === "flight" ? "bg-lime-400" : tone === "dark" ? "bg-white/30" : "bg-black/25",
              )}
            />
            {i < items.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-1/2 left-[10px] h-[calc(100%+10px)] w-px",
                  tone === "dark" ? "bg-white/15" : "bg-black/12",
                )}
              />
            )}
            <div
              className={cn(
                "flex min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-md",
                tone === "dark" ? "bg-bg-elevated" : "bg-white text-ink",
                stay ? "min-h-[88px]" : "min-h-[60px]",
              )}
            >
              <div
                className={cn(
                  "grid shrink-0 place-items-center self-stretch bg-cover bg-center",
                  stay ? "w-[104px]" : "w-[72px]",
                  !it.imageUrl && (tone === "dark" ? "bg-moss-900 text-lime-400" : "bg-moss-700/15 text-moss-700"),
                )}
                style={it.imageUrl ? { backgroundImage: `url(${it.imageUrl})` } : undefined}
              >
                {!it.imageUrl && <KindIcon item={it} />}
              </div>
              <div className="min-w-0 flex-1 py-2">
                <p className="text-[12px] leading-4 tabular-nums opacity-60">{it.time}</p>
                <p className="truncate text-[15px] leading-[22px] font-medium">{it.title}</p>
                {it.subtitle && <p className="truncate text-[13px] leading-[18px] opacity-65">{it.subtitle}</p>}
              </div>
              {it.trailing && <div className="shrink-0 pr-3">{it.trailing}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
