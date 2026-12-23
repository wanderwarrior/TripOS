"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

/**
 * Phones only: a slim bar that jumps to the Accept section, which otherwise
 * sits below the whole day-by-day plan. It goes away for good once the client
 * has reached that section.
 */
export function StickyAcceptBar({ targetId, label }: { targetId: string; label: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el || typeof IntersectionObserver === "undefined") return;
    let reached = false;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) reached = true;
      setShow(!reached && !entry.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [targetId]);

  if (!show) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ivory/95 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 backdrop-blur-md md:hidden print:hidden">
      <a
        href={`#${targetId}`}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-inkwash text-sm font-medium text-[var(--on-dark)] shadow-lift"
      >
        <Check className="h-4 w-4 text-gold" />
        {label}
      </a>
    </div>
  );
}
