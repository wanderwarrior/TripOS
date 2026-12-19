"use client";

import { useEffect, useState } from "react";
import { Lightbulb, X } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_PREFIX = "tripos:hint:";

/**
 * Lightweight inline tip that renders once per browser, then never again
 * after the user dismisses it. Keep copy short; use sparingly.
 */
export function OneTimeHint({
  id,
  title,
  children,
  className,
  variant = "soft",
}: {
  id: string;
  title?: string;
  children: React.ReactNode;
  className?: string;
  variant?: "soft" | "accent";
}) {
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setMounted(true);
    try {
      const v = localStorage.getItem(STORAGE_PREFIX + id);
      setDismissed(v === "1");
    } catch {
      setDismissed(false);
    }
  }, [id]);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(STORAGE_PREFIX + id, "1");
    } catch {
      // ignore — dismissal won't persist but that's fine
    }
  }

  if (!mounted || dismissed) return null;

  // Same slim look as PageGuide: one quiet line, a gold bulb, easy to dismiss.
  return (
    <aside
      className={cn(
        "relative flex items-start gap-3 rounded-[14px] border border-line bg-paper/80 py-3 pl-3 pr-10 text-sm shadow-soft",
        variant === "accent" && "border-[var(--gold-line)]",
        className
      )}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-deep">
        <Lightbulb className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1 self-center leading-relaxed text-ink-2">
        {title ? <span className="font-medium text-ink">{title}. </span> : null}
        <span className="text-muted">{children}</span>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-ink/[0.05] hover:text-ink"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </aside>
  );
}
