"use client";

// Small client-side motion primitives for the marketing surface. Kept generic
// so server-rendered content can be passed as `children` and only the wrapper
// animates — the copy stays in the RSC payload, the motion is progressive
// enhancement. All of these respect `prefers-reduced-motion`.

import {
  animate,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
} from "framer-motion";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const EASE = [0.22, 1, 0.36, 1] as const;

// Reveal / MockReveal / Stagger / StaggerItem are CSS + IntersectionObserver,
// not framer-motion. The server renders the content VISIBLE; after hydration
// only elements that are still below the fold are hidden, then shown as they
// scroll in. Before this, framer's `initial` put opacity:0 in the HTML, so the
// text above the fold stayed invisible until the JS bundle hydrated (phone LCP
// ~1.7-2 s on /about, /security, /contact) and blank if the JS failed.
// Styles: .tc-reveal / .tc-reveal-pending in globals.css.

/** `stagger`: seconds per position among the element's siblings. */
function useReveal<T extends HTMLElement>(delay = 0, from?: string, stagger = 0) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already on screen: never hide it
    if (from) el.style.setProperty("--reveal-from", from);
    const index = stagger && el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
    const wait = delay + index * stagger;
    if (wait) el.style.transitionDelay = `${wait}s`;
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
  }, [delay, from, stagger]);
  return ref;
}

/** Fade + rise into view, once. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 28,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const ref = useReveal<HTMLDivElement>(delay, `translateY(${y}px)`);
  return (
    <div ref={ref} className={cn("tc-reveal", className)}>
      {children}
    </div>
  );
}

/** Premium reveal for product mockups — subtle scale + directional slide-in. */
export function MockReveal({
  children,
  className,
  from = "right",
}: {
  children: ReactNode;
  className?: string;
  from?: "left" | "right";
}) {
  const dx = from === "left" ? -40 : 40;
  const ref = useReveal<HTMLDivElement>(0, `translate(${dx}px, 16px) scale(0.96)`);
  return (
    <div ref={ref} className={cn("tc-reveal", className)}>
      {children}
    </div>
  );
}

const StaggerGap = createContext(0.12);

/** Parent that staggers its <StaggerItem> children as the group scrolls in. */
export function Stagger({
  children,
  className,
  gap = 0.12,
}: {
  children: ReactNode;
  className?: string;
  gap?: number;
}) {
  return (
    <StaggerGap.Provider value={gap}>
      <div className={className}>{children}</div>
    </StaggerGap.Provider>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const gap = useContext(StaggerGap);
  const ref = useReveal<HTMLDivElement>(0, "translateY(26px)", gap);
  return (
    <div ref={ref} className={cn("tc-reveal", className)}>
      {children}
    </div>
  );
}

/** Counts up from 0 → `to` the first time it scrolls into view. */
export function CountUp({
  to,
  prefix = "",
  suffix = "",
  decimals = 0,
  duration = 1.8,
  className,
}: {
  to: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setValue(to);
      return;
    }
    const controls = animate(0, to, {
      duration,
      ease: EASE,
      onUpdate: (v) => setValue(v),
    });
    return () => controls.stop();
  }, [inView, to, duration, reduce]);

  const formatted =
    decimals > 0
      ? value.toFixed(decimals)
      : Math.round(value).toLocaleString("en-IN");

  return (
    <span ref={ref} className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/** Thin gold bar pinned to the top of the viewport that fills with page scroll. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 24,
    restDelta: 0.001,
  });
  return (
    <motion.div
      aria-hidden
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-[var(--gold-deep)] via-[#d8b876] to-[var(--gold-deep)]"
    />
  );
}
