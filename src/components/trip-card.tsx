"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { CalendarDays, User, Users } from "lucide-react";
import type { TripStatus } from "@prisma/client";
import { TRIP_STATUS_LABEL } from "@/lib/crm";
import { destinationGradient, destinationPhoto } from "@/lib/destination-photos";
import { TRIP_STAGE, TRIP_STAGE_COUNT, TRIP_NEXT_STEP, TRIP_STATUS_DOT } from "@/lib/trip-progress";
import { cn, formatDate } from "@/lib/utils";

type Props = {
  id: string;
  destination: string;
  days: number;
  travelers: number;
  travelType: string;
  status: TripStatus;
  leadName?: string | null;
  startDate: Date | string | null;
  createdAt: Date | string;
  index?: number;
};

// A trip at a glance: a destination photo (or a warm gradient when we have
// none), where it stands, and the one next step, so an agent can scan a wall
// of trips and know what each needs without opening it.
export function TripCard({
  id,
  destination,
  days,
  travelers,
  travelType,
  status,
  leadName,
  startDate,
  index = 0,
}: Props) {
  const photo = destinationPhoto(destination, "sm");
  const stage = TRIP_STAGE[status];
  const cancelled = status === "CANCELLED";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.04, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <Link
        href={`/trips/${id}`}
        className="group block overflow-hidden rounded-[18px] border border-line bg-paper shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--gold-line)] hover:shadow-lift"
      >
        <div
          className="relative aspect-[16/9] overflow-hidden"
          style={{ background: destinationGradient(destination) }}
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- small static thumbnail
            <img
              src={photo}
              alt=""
              loading="lazy"
              className={cn(
                "h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]",
                cancelled && "grayscale"
              )}
            />
          ) : (
            <span
              aria-hidden
              className="keep-serif absolute -right-2 -top-6 select-none font-display text-[120px] italic leading-none text-white/10"
            >
              {destination.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,.74)_0%,rgba(0,0,0,.38)_34%,rgba(0,0,0,0)_68%)]" />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11.5px] font-medium text-[#16191d] shadow-sm backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: TRIP_STATUS_DOT[status] }} />
            {TRIP_STATUS_LABEL[status]}
          </span>
          <div className="absolute inset-x-4 bottom-3 text-white">
            <p className="text-[12px] text-white/80">
              {travelType} · {days} {days === 1 ? "day" : "days"}
            </p>
            <h3 className="keep-serif truncate font-display text-[26px] leading-tight [text-shadow:0_1px_12px_rgba(0,0,0,.35)]">
              {destination}
            </h3>
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-1.5 text-ink-2">
              <User className="h-3.5 w-3.5 shrink-0 text-muted" />
              <span className="truncate">{leadName ?? "No client linked"}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3 text-muted">
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                <span className="tnum">{travelers}</span>
              </span>
              <span className="flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" />
                {startDate ? formatDate(startDate) : "Flexible"}
              </span>
            </span>
          </div>

          <div className="mt-3.5 flex gap-1" aria-hidden>
            {Array.from({ length: TRIP_STAGE_COUNT }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  !cancelled && i < stage ? "bg-gold" : "bg-ink/[0.08]"
                )}
              />
            ))}
          </div>
          <p className="mt-2 text-[12.5px] text-muted">{TRIP_NEXT_STEP[status]}</p>
        </div>
      </Link>
    </motion.div>
  );
}
