import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Bouton rond en verre pour revenir en arrière (même gabarit que `RoundGlassButton`). */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="grid size-12 shrink-0 place-items-center rounded-full border border-white/15 bg-black/30 text-text backdrop-blur-md hover:bg-black/45"
    >
      <ArrowLeft className="size-5" aria-hidden />
    </Link>
  );
}
