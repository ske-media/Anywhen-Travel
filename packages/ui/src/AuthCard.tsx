import type { ReactNode } from "react";
import { Orb } from "./Orb";
import { cn } from "./cn";

/** Écran sombre centré : halo olive, trame de points, orbe, titre (réf. 03). */
export function AuthCard({
  title,
  subtitle,
  topLeft,
  topRight,
  footer,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  topLeft?: ReactNode;
  topRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <main className={cn("aw-bg-night relative flex min-h-dvh flex-col", className)}>
      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-5 pt-5 pb-8">
        <div className="flex h-12 items-center justify-between">
          <div>{topLeft}</div>
          <div>{topRight}</div>
        </div>
        <div className="-mt-4 flex flex-col items-center text-center">
          <Orb />
          <h1 className="mt-7 font-display text-[32px] leading-10 font-medium tracking-tight">{title}</h1>
          {subtitle && (
            <p className="mt-2.5 max-w-[340px] text-[15px] leading-[22px] text-text-muted">{subtitle}</p>
          )}
        </div>
        <div className="mt-8 flex-1">{children}</div>
        {footer && <div className="mt-8 text-center text-[15px] text-text-muted">{footer}</div>}
      </div>
    </main>
  );
}

/** Bouton rond en verre sombre (retour, action) des écrans d'auth. */
export function RoundGlassButton({
  children,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "grid size-12 place-items-center rounded-full border border-white/10 bg-white/8 text-text hover:bg-white/14 [&>svg]:size-5",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
