"use client";

// Saves the variant the server rendered (so the visitor keeps it) and records
// one exposure per session. Renders nothing.

import { useEffect } from "react";
import { EXPERIMENT_COOKIE, decodeAssignments, encodeAssignments } from "@/lib/experiments";
import { trackOncePerSession } from "@/lib/track";

export function ExperimentTracker({ experiment, variant, active }: { experiment: string; variant: string; active: boolean }) {
  useEffect(() => {
    if (!active) return;
    const m = document.cookie.match(new RegExp(`(?:^|; )${EXPERIMENT_COOKIE}=([^;]*)`));
    const current = decodeAssignments(m?.[1]);
    if (current[experiment] !== variant) {
      current[experiment] = variant;
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${EXPERIMENT_COOKIE}=${encodeURIComponent(encodeAssignments(current))}; Path=/; Max-Age=${90 * 86400}; SameSite=Lax${secure}`;
    }
    trackOncePerSession("experiment_exposure", experiment, { experiment, variant });
  }, [experiment, variant, active]);
  return null;
}
