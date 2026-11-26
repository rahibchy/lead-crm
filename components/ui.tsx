import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

// Design rule: Moss (mint) is the ONE filled action per screen; everything else is outlined or text.
type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-foreground hover:bg-brand-hover",
  secondary: "bg-surface/60 text-foreground shadow-[inset_0_0_0_1px_rgba(9,53,46,0.45)] hover:bg-surface",
  ghost: "text-foreground hover:bg-zinc-100",
  danger: "bg-surface/60 text-danger shadow-[inset_0_0_0_1px_rgba(163,64,46,0.45)] hover:bg-red-50",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium tracking-[0.01em] transition-colors",
        "disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fern",
        size === "md" ? "h-11 px-5 text-sm" : "h-9 px-3.5 text-sm",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

const fieldBase =
  "rounded-lg border border-border bg-surface px-3 text-base sm:text-sm text-foreground placeholder:text-zinc-400 transition-colors hover:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-fern/20 focus:border-fern";

// Full width unless the caller sets its own width (w-*).
const width = (className?: string) => (className && /(^|\s)w-/.test(className) ? "" : "w-full");
const height = (className?: string) => (className && /(^|\s)h-/.test(className) ? "" : "h-11");

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldBase, width(className), height(className), className)} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(fieldBase, width(className), height(className), "pr-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldBase, width(className), "py-2 min-h-24", className)} {...props} />;
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-zinc-700">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/** White paper card on the sage canvas: 12px radius, 0.5px hairline, no shadow. */
export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement> & { "data-testid"?: string }) {
  return (
    <div className={cn("hairline rounded-xl bg-surface", className)} {...rest}>
      {children}
    </div>
  );
}

/** Small 4px-radius tag. */
export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "green" | "red" | "brand" | "amber" | "ink"; children: ReactNode }) {
  const tones = {
    neutral: "bg-zinc-100 text-zinc-700",
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-red-50 text-red-700",
    brand: "bg-indigo-50 text-indigo-700",
    amber: "bg-amber-50 text-amber-800",
    ink: "bg-foreground text-white",
  };
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium leading-4", tones[tone])}>
      {children}
    </span>
  );
}

/** Uppercase stamped label, e.g. WON / LOST. */
export function Stamp({ tone = "ink", children }: { tone?: "ink" | "fern" | "clay"; children: ReactNode }) {
  const tones = { ink: "text-foreground ring-foreground/50", fern: "text-fern ring-fern/50", clay: "text-danger ring-danger/50" };
  return <span className={cn("label-caps inline-flex items-center rounded px-1.5 py-[3px] text-[9.5px] leading-none ring-1 ring-inset", tones[tone])}>{children}</span>;
}

/** Bracket axis label above a page or section title: "[ Pipeline ]" */
export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("label-bracket", className)}>[ {children} ]</p>;
}

export function Alert({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  const tones = {
    error: "bg-red-50 text-red-800 border-red-200",
    success: "bg-emerald-50 text-emerald-800 border-emerald-200",
    info: "bg-indigo-50 text-indigo-800 border-indigo-200",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg border px-3 py-2 text-sm", tones[tone])}>
      {children}
    </div>
  );
}
