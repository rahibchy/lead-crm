/**
 * Trellis logo: three trellis-lattice diamonds rising to the upper right — pipeline stages —
 * with the top cell filled Moss (the won deal). On a Forest Ink tile so it reads as a favicon.
 * Below 24px the lines are drawn heavier so they stay crisp.
 */
export function LogoMark({ size = 32, className, title }: { size?: number; className?: string; title?: string }) {
  const sw = size < 24 ? 2 : 1.4;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect width="32" height="32" rx="8" fill="#09352e" />
      <path d="M10 15.5 15.5 21 10 26.5 4.5 21Z" stroke="#ffffff" strokeWidth={sw} strokeLinejoin="round" />
      <path d="M16 9.5 21.5 15 16 20.5 10.5 15Z" stroke="#ffffff" strokeWidth={sw} strokeLinejoin="round" />
      <path d="M22 4 27.5 9.5 22 15 16.5 9.5Z" fill="#85c093" />
    </svg>
  );
}

export function Logo({ size = 30, showText = true, className }: { size?: number; showText?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <LogoMark size={size} title={showText ? undefined : "Trellis"} />
      {showText ? (
        <span className="flex items-baseline gap-1.5 leading-none">
          <span className="text-[17px] font-semibold tracking-[-0.01em] text-foreground">Trellis</span>
          <span className="label-caps text-[10px] text-muted">CRM</span>
        </span>
      ) : null}
    </span>
  );
}
