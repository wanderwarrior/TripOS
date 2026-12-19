"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Lightbulb, X } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_PREFIX = "tripos:guide:";
const DEFAULT_EYEBROW = "What to do here";

/**
 * A one-time orientation banner for a page: explains the page's place in the
 * agency workflow and points at the next action. Dismissable per browser
 * (localStorage), so first-time users get steered while power users can clear
 * it for good. Keep `body` to a sentence or two.
 */
export function PageGuide({
  id,
  eyebrow = DEFAULT_EYEBROW,
  body,
  cta,
  className,
}: {
  id: string;
  eyebrow?: string;
  body: React.ReactNode;
  cta?: { label: string; href: string };
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setMounted(true);
    try {
      setDismissed(localStorage.getItem(STORAGE_PREFIX + id) === "1");
    } catch {
      setDismissed(false);
    }
  }, [id]);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(STORAGE_PREFIX + id, "1");
    } catch {
      // ignore — won't persist, harmless
    }
  }

  if (!mounted || dismissed) return null;

  return (
    <aside
      className={cn(
        "relative mb-6 flex items-start gap-3 rounded-[14px] border border-line bg-paper/80 py-3 pl-3 pr-10 text-sm shadow-soft sm:items-center",
        className
      )}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-deep">
        <Lightbulb className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1 leading-relaxed text-ink-2 sm:flex sm:items-center sm:gap-3">
        <p className="min-w-0 sm:flex-1">
          {eyebrow !== DEFAULT_EYEBROW ? (
            <span className="font-medium text-ink">{eyebrow}. </span>
          ) : null}
          {body}
        </p>
        {cta ? (
          <Link
            href={cta.href}
            className="mt-1 inline-flex shrink-0 items-center gap-1 font-medium text-gold-deep hover:text-ink sm:mt-0"
          >
            {cta.label}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss tip"
        className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-ink/[0.05] hover:text-ink"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </aside>
  );
}
