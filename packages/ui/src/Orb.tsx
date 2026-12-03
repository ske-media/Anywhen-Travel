import { cn } from "./cn";

/** Orbe-globe vert (réf. 03). Décoratif. */
export function Orb({ size = 104, className }: { size?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("aw-orb relative", className)} style={{ width: size, height: size }}>
      <span className="aw-orb-ring" />
      <span className="aw-orb-core" />
    </div>
  );
}
