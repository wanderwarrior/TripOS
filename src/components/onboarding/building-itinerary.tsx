"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

// Shown while createTripAction writes the first itinerary (a single server
// round trip, typically 10–40 s). The stages describe what the request is
// doing, paced on a timer; the last one holds until the page navigates.
const STAGES = [
  "Reading your trip details",
  "Planning the route, day by day",
  "Suggesting stays and experiences",
  "Writing each day's plan",
  "Laying out the client proposal",
];
const STAGE_MS = 3200;

export function BuildingItinerary({
  destination,
  nights,
  travellers,
}: {
  destination: string | null;
  nights: number | null;
  travellers: number | null;
}) {
  const [stage, setStage] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStage((s) => Math.min(STAGES.length - 1, s + 1));
    }, STAGE_MS);
    const slowId = window.setTimeout(() => setSlow(true), 30_000);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(slowId);
    };
  }, []);

  const days = nights ? Math.min(nights + 1, 4) : 3;
  const summary =
    destination && nights && travellers
      ? `${nights} nights in ${destination} for ${travellers} ${travellers === 1 ? "traveller" : "travellers"}`
      : "Your trip";

  return (
    <section aria-live="polite" aria-busy="true" className="text-center">
      <div className="wl-orb mx-auto" aria-hidden>
        <span className="wl-orb-core" />
      </div>
      <p className="tc-eyebrow gold mt-8">Building your itinerary</p>
      <h1 className="mt-3 font-display text-[30px] leading-tight text-ink md:text-[40px]">{summary}</h1>

      <ol className="mx-auto mt-8 max-w-sm space-y-2.5 text-left">
        {STAGES.map((s, i) => {
          const done = i < stage;
          const active = i === stage;
          return (
            <li
              key={s}
              className={cn(
                "flex items-center gap-3 text-sm transition-all duration-500",
                done ? "text-ink-2" : active ? "text-ink" : "text-faint opacity-60"
              )}
            >
              <span
                className={cn(
                  "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-500",
                  done ? "border-gold bg-gold text-[#0c1620]" : active ? "border-gold" : "border-line"
                )}
              >
                {done ? <Check className="h-3 w-3" /> : active ? <span className="wl-pulse h-1.5 w-1.5 rounded-full bg-gold" /> : null}
              </span>
              {s}
            </li>
          );
        })}
      </ol>

      <div className="mx-auto mt-10 grid max-w-xl gap-3 text-left" aria-hidden>
        {Array.from({ length: days }, (_, i) => (
          <div
            key={i}
            className="wl-ghost rounded-xl border border-line bg-paper/50 p-4 backdrop-blur-md"
            style={{ animationDelay: `${i * 180}ms` }}
          >
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-gold">Day {i + 1}</span>
              <span className="wl-shimmer h-3 w-40 rounded-full" />
            </div>
            <span className="wl-shimmer mt-3 block h-2.5 w-full rounded-full" />
            <span className="wl-shimmer mt-2 block h-2.5 w-3/4 rounded-full" />
          </div>
        ))}
      </div>

      <p className="mt-8 text-xs text-faint">
        {slow
          ? "Detailed trips take a little longer. Almost there."
          : "Please keep this tab open."}
      </p>
    </section>
  );
}
