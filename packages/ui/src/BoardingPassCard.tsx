import type { ReactNode } from "react";
import { MapPin, Plane } from "lucide-react";
import { cn } from "./cn";

export const PASS_COLORS = ["lime", "violet", "pink", "sky", "sand"] as const;
export type PassColor = (typeof PASS_COLORS)[number];

/** Couleur attribuée par rang (0, 1, 2…), en boucle. */
export function passColorForRank(rank: number): PassColor {
  const n = PASS_COLORS.length;
  return PASS_COLORS[((rank % n) + n) % n] as PassColor;
}

const colorClass: Record<PassColor, string> = {
  lime: "bg-pass-lime text-ink",
  violet: "bg-pass-violet text-white",
  pink: "bg-pass-pink text-white",
  sky: "bg-pass-sky text-ink",
  sand: "bg-pass-sand text-ink",
};

export interface PassEndpoint {
  iata: string;
  city: string;
}

export interface PassStubItem {
  label: string;
  value: ReactNode;
}

export interface BoardingPassCardProps {
  color: PassColor;
  from: PassEndpoint;
  to: PassEndpoint;
  /** Ex. « 11 h 40 ». */
  durationLabel: string;
  /** Ex. « 14 mars 2027 ». */
  dateLabel: string;
  /** Talon : Deal Score, escales, cabine… */
  stub?: PassStubItem[];
  /** Prix vedette (total réel), déjà formaté. */
  price?: ReactNode;
  /** Ligne sous le prix, ex. « billets seuls 512 CHF ». */
  priceNote?: ReactNode;
  badges?: ReactNode;
  /** `unavailable` grise la carte ; `skeleton` affiche le squelette de chargement. */
  state?: "default" | "unavailable" | "skeleton";
  /** Version compacte pour les piles (sans talon). */
  compact?: boolean;
  className?: string;
}

function Endpoint({ p, align }: { p: PassEndpoint; align: "left" | "right" }) {
  return (
    <div className={cn("min-w-0", align === "right" && "text-right")}>
      <p className="font-display text-[44px] leading-[44px] font-medium tracking-tight tabular-nums">
        {p.iata}
      </p>
      <p
        className={cn(
          "mt-1.5 flex items-center gap-1 text-[13px] leading-[18px] opacity-80",
          align === "right" && "justify-end",
        )}
      >
        <MapPin className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{p.city}</span>
      </p>
    </div>
  );
}

/** Carte résultat en forme de carte d'embarquement (réf. 04). */
export function BoardingPassCard({
  color,
  from,
  to,
  durationLabel,
  dateLabel,
  stub,
  price,
  priceNote,
  badges,
  state = "default",
  compact,
  className,
}: BoardingPassCardProps) {
  if (state === "skeleton") {
    return (
      <div
        aria-hidden
        className={cn("aw-pass aw-skeleton h-[212px] rounded-xl bg-white/8", className)}
      />
    );
  }
  return (
    <article
      className={cn(
        "aw-pass relative rounded-xl px-6 pt-6 pb-5",
        colorClass[color],
        !compact && "aw-pass-notched",
        state === "unavailable" && "opacity-45 grayscale",
        className,
      )}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <Endpoint p={from} align="left" />
        <div className="flex flex-col items-center pt-1.5">
          <div className="flex items-center gap-1.5">
            <span className="h-px w-3 border-t border-dashed border-current opacity-50" aria-hidden />
            <span className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-black px-3 text-[13px] font-medium whitespace-nowrap text-white">
              <Plane className="size-3.5 rotate-45" aria-hidden />
              {durationLabel}
            </span>
            <span className="h-px w-3 border-t border-dashed border-current opacity-50" aria-hidden />
          </div>
          <p className="mt-2.5 text-[13px] leading-[18px] whitespace-nowrap opacity-80">{dateLabel}</p>
        </div>
        <Endpoint p={to} align="right" />
      </div>

      {!compact && (
        <>
          <div className="my-5 border-t border-dashed border-current opacity-30" aria-hidden />
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            {stub && stub.length > 0 && (
              <dl className="flex flex-1 basis-[230px] gap-4 rounded-lg bg-black/8 px-3.5 py-2.5">
                {stub.map((s) => (
                  <div key={s.label}>
                    <dt className="text-[11px] leading-[14px] tracking-[0.02em] whitespace-nowrap uppercase opacity-65">
                      {s.label}
                    </dt>
                    <dd className="text-[15px] leading-[22px] font-medium whitespace-nowrap tabular-nums">
                      {s.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {price != null && (
              <div className="ml-auto shrink-0 text-right">
                <p className="font-display text-[28px] leading-8 font-medium tabular-nums">{price}</p>
                {priceNote && <p className="text-[12px] leading-4 opacity-70">{priceNote}</p>}
              </div>
            )}
          </div>
          {badges && <div className="mt-4 flex flex-wrap gap-1.5">{badges}</div>}
        </>
      )}
    </article>
  );
}

/** Pile de cartes : chaque carte recouvre la précédente (réf. 04). */
export function BoardingPassStack({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("aw-pass-stack", className)}>{children}</div>;
}
