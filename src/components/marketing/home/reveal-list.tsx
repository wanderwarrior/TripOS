"use client";

// A list whose items rise into view one after another, keeping <ul>/<li>
// semantics. Same contract as motion-primitives' Reveal: items are visible in
// the server HTML; only those still below the fold are hidden after hydration.

import { useEffect, useRef, type ReactNode } from "react";

export function RevealList({ children, className, gap = 0.07 }: { children: ReactNode; className?: string; gap?: number }) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const items = (Array.from(root.children) as HTMLElement[]).filter((el) => el.getBoundingClientRect().top >= window.innerHeight);
    items.forEach((el, i) => {
      el.style.setProperty("--reveal-from", "translateY(22px)");
      el.style.transitionDelay = `${(i % 4) * gap}s`;
      el.classList.add("tc-reveal", "tc-reveal-pending");
    });
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.remove("tc-reveal-pending");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -60px 0px" },
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [gap]);
  return (
    <ul ref={ref} className={className}>
      {children}
    </ul>
  );
}

/** One block that rises into view (same behaviour as motion-primitives' Reveal,
 *  without pulling framer-motion into the home page). */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already on screen: never hide it
    el.style.setProperty("--reveal-from", "translateY(28px)");
    el.classList.add("tc-reveal-pending");
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        el.classList.remove("tc-reveal-pending");
        io.disconnect();
      },
      { rootMargin: "0px 0px -80px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className ? `tc-reveal ${className}` : "tc-reveal"}>
      {children}
    </div>
  );
}
