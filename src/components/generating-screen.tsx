"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { destinationGradient, destinationPhoto } from "@/lib/destination-photos";
import { cn } from "@/lib/utils";

export type GeneratingStop = { city: string; nights: number };

/**
 * Full-screen "building your trip" view shown while a trip is generated.
 * The server does the work in one request, so the steps are paced by time,
 * not reported by the server: they name what really happens, in order, and
 * the bar never claims to be finished. Rendered into document.body so no
 * ancestor's stacking context can put the app header above it.
 */
export function GeneratingScreen({
  destination,
  days,
  stops = [],
  fromBrief = false,
}: {
  destination?: string;
  days?: number;
  stops?: GeneratingStop[];
  fromBrief?: boolean;
}) {
  const reduce = useReducedMotion();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setElapsed((Date.now() - started) / 1000), 250);
    return () => clearInterval(id);
  }, []);

  const dayCount = days && days > 0 ? days : 7;
  // Rough length of a generation: longer trips take longer to write.
  const expected = Math.min(70, 10 + dayCount * 2.5);
  const steps = [
    { label: fromBrief ? "Reading your brief" : "Reading your route", until: 2 },
    { label: fromBrief ? "Working out the route and dates" : "Planning each day around your activities", until: 5 },
    { label: days ? `Writing all ${days} days` : "Writing each day", until: expected * 0.75 },
    { label: "Choosing a photo for every day", until: expected },
    { label: "Finishing up", until: Infinity },
  ];
  const current = steps.findIndex((s) => elapsed < s.until);
  const progress = Math.min(0.95, 1 - Math.exp(-elapsed / (expected * 0.53)));
  const photo = destinationPhoto(destination);
  const route = stops.filter((s) => s.city.trim());

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="generating-title"
      aria-busy="true"
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-inkwash p-4"
    >
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: photo ? `url(${photo})` : destinationGradient(destination) }}
        initial={{ scale: 1.04, opacity: 0 }}
        animate={{ scale: reduce ? 1.04 : 1.14, opacity: 1 }}
        transition={{ scale: { duration: 40, ease: "linear" }, opacity: { duration: 0.6 } }}
      />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/35 to-black/70" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-md rounded-2xl border border-white/15 bg-black/55 p-7 text-white shadow-lift backdrop-blur-md md:p-9"
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-white/70">Building your trip</p>
        <h2 id="generating-title" className="mt-2 font-display text-4xl leading-tight md:text-5xl">
          {destination?.trim() || "Your itinerary"}
        </h2>
        {days ? <p className="mt-1 text-sm text-white/75">{days} days</p> : null}

        {route.length > 0 && (
          <ol className="mt-5 flex flex-wrap items-center gap-1.5" aria-label="Route">
            {route.map((s, i) => (
              <li key={`${s.city}-${i}`} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden className="text-white/50">→</span>}
                <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs backdrop-blur-sm">
                  <span className="font-mono text-white/70">{s.nights}N</span> {s.city.trim()}
                </span>
              </li>
            ))}
          </ol>
        )}

        <ul className="mt-8 space-y-3">
          {steps.map((s, i) => {
            const done = i < current;
            const active = i === current;
            return (
              <li
                key={s.label}
                className={cn(
                  "flex items-center gap-3 text-sm transition-opacity duration-500",
                  done ? "text-white/85" : active ? "text-white" : "text-white/50"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                    done ? "border-white/60 bg-white/20" : active ? "border-white" : "border-white/30"
                  )}
                >
                  {done ? (
                    <Check className="h-3 w-3" />
                  ) : active ? (
                    <Loader2 className={cn("h-3 w-3", !reduce && "animate-spin")} />
                  ) : null}
                </span>
                {s.label}
              </li>
            );
          })}
        </ul>

        <div className="mt-8 h-1 overflow-hidden rounded-full bg-white/20" aria-hidden>
          <div
            className="h-full rounded-full bg-white transition-[width] duration-300 ease-out"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <p className="mt-3 text-xs text-white/65">Takes up to a minute. Please keep this tab open.</p>
        <p className="sr-only" aria-live="polite">
          {steps[current]?.label}
        </p>
      </motion.div>
    </div>,
    document.body
  );
}
