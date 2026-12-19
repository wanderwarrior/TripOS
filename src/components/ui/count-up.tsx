"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Animated KPI number. Takes the already-formatted value ("₹1,24,500",
// "12", "38%") and counts the numeric part up from zero, keeping the
// prefix, suffix and Indian digit grouping.
//
// It only animates on in-app navigation. On a full page load the server
// HTML is already on screen, so resetting it to zero would flicker: the
// first hydration pass is skipped. Reduced-motion users get the final value.

let hydrated = false;

/** Called once the first client commit has finished (see ThemeSync). */
export function markHydrated() {
  hydrated = true;
}

const NUM = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/;

function format(n: number, decimals: number, grouped: boolean) {
  return n.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: grouped,
  });
}

export function CountUp({ value, duration = 900 }: { value: string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const raf = useRef<number | null>(null);

  useLayoutEffect(() => {
    const firstPass = !hydrated;
    if (firstPass) {
      // Every CountUp in the initial hydration commit sees `false`.
      queueMicrotask(() => {
        hydrated = true;
      });
    }
    const m = NUM.exec(value);
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (firstPass || !m || reduce) {
      setShown(value);
      return;
    }
    const [, pre, digits, post] = m;
    const target = Number(digits.replace(/,/g, ""));
    if (!Number.isFinite(target) || target === 0) {
      setShown(value);
      return;
    }
    const decimals = digits.includes(".") ? digits.split(".")[1].length : 0;
    const grouped = digits.includes(",");
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(t >= 1 ? value : pre + format(target * eased, decimals, grouped) + post);
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    setShown(pre + format(0, decimals, grouped) + post);
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current != null) cancelAnimationFrame(raf.current);
    };
  }, [value, duration]);

  return <>{shown}</>;
}
