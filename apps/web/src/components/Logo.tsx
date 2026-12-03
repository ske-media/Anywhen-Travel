import Link from "next/link";

export function Logo({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 font-display text-[20px] font-medium tracking-tight ${className}`}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M6.5 14.5 17.5 7.5l-4 10-1.5-4.5z" fill="currentColor" />
      </svg>
      Anywhen
    </Link>
  );
}
