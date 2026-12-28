// Small building blocks shared by the homepage sections. Server-safe.

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SectionHead({
  eyebrow,
  title,
  sub,
  id,
  align = "center",
  dark = false,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  sub?: ReactNode;
  /** id for the heading, for aria-labelledby. */
  id?: string;
  align?: "center" | "left";
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(align === "center" ? "mx-auto max-w-3xl text-center" : "max-w-2xl", className)}>
      {eyebrow ? (
        <p className={cn("text-[12px] font-semibold uppercase tracking-[0.2em]", dark ? "text-[#e3c98f]" : "text-gold-deep")}>{eyebrow}</p>
      ) : null}
      <h2
        id={id}
        className={cn(
          "mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight sm:text-[2.6rem] md:text-5xl",
          dark ? "text-white" : "text-ink",
        )}
      >
        {title}
      </h2>
      {sub ? (
        <p className={cn("mt-4 text-pretty text-[17px] leading-relaxed md:text-lg", dark ? "text-white/70" : "text-ink-2")}>{sub}</p>
      ) : null}
    </div>
  );
}

/** "Real tripOS screen · sample data" — on every product picture. */
export function SampleTag({ children = "Real tripOS screen · sample data", dark = false, className }: { children?: ReactNode; dark?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        // Phones render the site at zoom 0.8 (globals.css), so the label is larger there to stay legible.
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[12px] uppercase tracking-[0.1em] sm:text-[10.5px] sm:tracking-[0.12em]",
        dark ? "bg-white/10 text-white/70" : "bg-ink/[0.05] text-muted",
        className,
      )}
    >
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", dark ? "bg-[#e3c98f]" : "bg-gold")} />
      {children}
    </span>
  );
}

/** A light browser window around a screenshot or live UI. */
export function BrowserFrame({ children, url = "thetripos.com", className }: { children: ReactNode; url?: string; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-line bg-paper shadow-lift", className)}>
      <div className="flex items-center gap-3 border-b border-line bg-paper-2 px-3.5 py-2.5" aria-hidden>
        <span className="flex gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full bg-[#e7e2d6]" />
          <i className="h-2.5 w-2.5 rounded-full bg-[#e7e2d6]" />
          <i className="h-2.5 w-2.5 rounded-full bg-[#e7e2d6]" />
        </span>
        <span className="mx-auto truncate rounded-md bg-canvas px-3 py-0.5 font-mono text-[10.5px] text-muted">{url}</span>
        <span className="w-[42px]" />
      </div>
      {children}
    </div>
  );
}

/** A phone body with a notch; children fill the screen. */
export function PhoneFrame({ children, className, screenClassName }: { children: ReactNode; className?: string; screenClassName?: string }) {
  return (
    <div className={cn("relative rounded-[2.6rem] bg-[#0b1016] p-[9px] shadow-[0_40px_80px_-30px_rgba(8,15,23,0.55),inset_0_0_0_1px_rgba(255,255,255,0.08)]", className)}>
      <div className={cn("relative overflow-hidden rounded-[2.05rem] bg-[#f8f6f2]", screenClassName)}>{children}</div>
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-[15px] h-[18px] w-[30%] -translate-x-1/2 rounded-full bg-[#0b1016]" />
    </div>
  );
}

/** Fills a .tc-range track up to its thumb (WebKit has no native fill). */
export function rangeFill(value: number, min: number, max: number): CSSProperties {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return { "--pct": `${Math.min(100, Math.max(0, pct))}%` } as CSSProperties;
}

export function inr(n: number) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
