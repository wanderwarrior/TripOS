"use client";

import { useEffect } from "react";
import { applyThemePref, readThemePref } from "@/lib/theme";
import { markHydrated } from "@/components/ui/count-up";

/** Follows the device's light/dark setting live while the preference is "system". */
export function ThemeSync() {
  useEffect(() => {
    // Runs after the hydration commit: later KPI mounts may animate.
    markHydrated();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readThemePref() === "system") applyThemePref("system");
    };
    mq.addEventListener("change", onChange);
    // Another tab changed the preference.
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === "tripos-theme") applyThemePref(readThemePref());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      mq.removeEventListener("change", onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return null;
}
