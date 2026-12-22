import { Fragment } from "react";
import { ArrowDown, BedDouble, Car, Check, Lock, MapPin, Utensils } from "lucide-react";
import type { ItineraryContent, ItineraryDay } from "@/lib/ai";
import { destinationGradient } from "@/lib/destination-photos";
import { cn } from "@/lib/utils";

export type TeaserPreview = {
  agency: string;
  destination: string;
  days: number;
  travelers: number;
  itinerary: ItineraryContent | null;
  /** Cover photo: the itinerary's own, else the bundled destination photo. */
  cover?: string | null;
};

type TeaserStyle = { theme: string; surfaceColor: string; accentColor: string; tintColor: string };

/** What starting the trial opens. Keep every line true for every plan. */
const OPENS = [
  "The full plan for every day",
  "Edit anything, add hotels and your prices",
  "8 proposal designs with your logo",
  "Send it as a link or a PDF",
];

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The first itinerary as the client would see it, behind the trial paywall:
 * the cover, every day's photo and title, and day 1 in full. Later days
 * arrive from the server as a title, a city, a photo and a short opener only
 * (see trips/[id]/page.tsx), so the blur hides nothing the browser holds.
 */
export function ProposalTeaser({
  preview,
  style,
  locked,
  unlock,
}: {
  preview: TeaserPreview;
  style: TeaserStyle;
  locked: boolean;
  /** The call to action between day 1 and the locked days; `when` ends "Opens …". */
  unlock?: { label: string; note: string; when: string };
}) {
  const days = preview.itinerary?.days ?? [];
  const heading =
    style.theme === "minimal" ? "font-semibold tracking-tight" : style.theme === "editorial" ? "font-display italic" : "font-display";
  const cover = preview.cover ?? preview.itinerary?.coverImageUrl ?? null;
  const lockedCount = locked ? Math.max(0, days.length - 1) : 0;
  const hint = `Opens ${unlock?.when ?? "with your free trial"}`;
  // A strip of one repeated photo (older trips, bundled fallback) adds nothing.
  const glance = days.length > 1 && new Set(days.map((d) => d.imageUrl).filter(Boolean)).size > 1;

  return (
    <div
      className="mt-5 overflow-hidden rounded-2xl border shadow-lift break-words"
      style={{ background: style.tintColor, color: style.surfaceColor }}
    >
      {/* cover */}
      <header
        className="relative isolate flex min-h-[340px] flex-col justify-end overflow-hidden p-6 text-white md:min-h-[440px] md:p-10"
        style={{ background: destinationGradient(preview.destination) }}
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- stored trip photo, any host
          <img src={cover} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        ) : null}
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{ background: `linear-gradient(180deg, rgba(0,0,0,.08) 0%, rgba(0,0,0,.28) 45%, ${style.surfaceColor}f2 100%)` }}
        />
        <p className="self-start rounded-full bg-black/40 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-white/90 backdrop-blur-sm">
          {preview.agency} · Private preview
        </p>
        <h1 className={cn("mt-3 text-5xl leading-[1.02] [text-shadow:0_2px_18px_rgba(0,0,0,.35)] md:text-7xl", heading)}>
          {preview.destination}
        </h1>
        <p className="mt-3 text-sm text-white/90">
          {preview.days} {preview.days === 1 ? "day" : "days"} · {preview.travelers}{" "}
          {preview.travelers === 1 ? "traveller" : "travellers"}
        </p>
        {preview.itinerary?.summary ? (
          <p className="mt-3 max-w-xl leading-relaxed text-white/85 line-clamp-3">{preview.itinerary.summary}</p>
        ) : null}
      </header>

      {/* every day at a glance */}
      {glance ? (
        <section className="pt-6" aria-label="Days at a glance">
          <p className="px-6 text-xs uppercase tracking-[0.18em] opacity-70 md:px-10">Your {days.length} days at a glance</p>
          {/* Runs to the card's edges so a cut-off tile reads as "scroll for more". */}
          <ol className="mt-3 flex snap-x scroll-px-6 gap-3 overflow-x-auto px-6 pb-2 md:scroll-px-10 md:px-10">
            {days.map((day, i) => (
              <li key={i} className="relative w-32 shrink-0 snap-start overflow-hidden rounded-xl md:w-36">
                <Photo src={day.imageUrl} fallback={day.city || preview.destination} className="aspect-[4/5]" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-2.5 text-white">
                  <p className="text-[10px] uppercase tracking-widest text-white/75">Day {pad(i + 1)}</p>
                  <p className="truncate text-sm font-medium">{day.city || day.title}</p>
                </div>
                {locked && i > 0 ? (
                  <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white backdrop-blur">
                    <Lock className="h-3 w-3" aria-label={hint} />
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* day by day */}
      <div className="space-y-5 p-6 md:p-10">
        {days.map((day, i) => {
          const dayLocked = locked && i > 0;
          return (
            <Fragment key={i}>
              <article className="overflow-hidden rounded-2xl bg-white/75 ring-1 ring-black/5 md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                <div className="relative">
                  <Photo
                    src={day.imageUrl}
                    fallback={day.city || preview.destination}
                    className="aspect-[16/10] md:aspect-auto md:h-full md:min-h-[230px]"
                    eager={i === 0}
                  />
                  <span
                    className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-widest"
                    style={{ background: style.surfaceColor, color: style.accentColor }}
                  >
                    Day {pad(i + 1)}
                  </span>
                </div>
                <div className="p-5 md:p-6">
                  {day.city ? (
                    <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-widest opacity-70">
                      <MapPin className="h-3 w-3" />
                      {day.city}
                    </p>
                  ) : null}
                  <h2 className={cn("mt-1.5 text-2xl leading-tight", heading)}>{day.title}</h2>
                  {dayLocked ? <LockedBody summary={day.summary} hint={hint} /> : <DayBody day={day} accent={style.surfaceColor} />}
                </div>
              </article>

              {i === 0 && lockedCount > 0 && unlock ? (
                <aside className="rounded-2xl p-5 text-white md:p-7" style={{ background: style.surfaceColor }}>
                  <p className="text-xs uppercase tracking-[0.18em]" style={{ color: style.accentColor }}>
                    Your itinerary is ready
                  </p>
                  <h3 className={cn("mt-2 text-2xl leading-tight md:text-3xl", heading)}>
                    {lockedCount} more {lockedCount === 1 ? "day is" : "days are"} written and waiting
                  </h3>
                  <ul className="mt-4 grid gap-2 text-sm text-white/85 sm:grid-cols-2">
                    {OPENS.map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: style.accentColor }} />
                        {line}
                      </li>
                    ))}
                  </ul>
                  <a
                    href="#start-trial"
                    className="mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold shadow-lift transition hover:brightness-105"
                    style={{ background: style.accentColor, color: style.surfaceColor }}
                  >
                    {unlock.label}
                    <ArrowDown className="h-4 w-4" />
                  </a>
                  <p className="mt-2 text-xs text-white/70">{unlock.note}</p>
                </aside>
              ) : null}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function Photo({ src, fallback, className, eager }: { src?: string | null; fallback: string; className?: string; eager?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden", className)} style={{ background: destinationGradient(fallback) }}>
      {src?.trim() ? (
        // eslint-disable-next-line @next/next/no-img-element -- stored trip photo, any host
        <img
          src={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
    </div>
  );
}

function DayBody({ day, accent }: { day: ItineraryDay; accent: string }) {
  const meals = [day.meals?.breakfast && "Breakfast", day.meals?.lunch && "Lunch", day.meals?.dinner && "Dinner"].filter(Boolean);
  const stay = [day.hotel, day.roomType].filter((x) => x?.trim()).join(" · ");
  return (
    <>
      {day.summary ? <p className="mt-2 whitespace-pre-line leading-relaxed opacity-90">{day.summary}</p> : null}
      {day.activities?.length ? (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {day.activities.map((a) => (
            <li key={a} className="rounded-full px-2.5 py-1 text-xs" style={{ background: `${accent}12` }}>
              {a}
            </li>
          ))}
        </ul>
      ) : null}
      {stay || meals.length || day.transferNote ? (
        <div className="mt-3 space-y-1 text-sm opacity-85">
          {stay ? (
            <p className="flex items-start gap-2">
              <BedDouble className="mt-0.5 h-4 w-4 shrink-0" />
              {stay}
            </p>
          ) : null}
          {meals.length ? (
            <p className="flex items-start gap-2">
              <Utensils className="mt-0.5 h-4 w-4 shrink-0" />
              {meals.join(", ")}
            </p>
          ) : null}
          {day.transferNote ? (
            <p className="flex items-start gap-2">
              <Car className="mt-0.5 h-4 w-4 shrink-0" />
              {day.transferNote}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function LockedBody({ summary, hint }: { summary?: string; hint: string }) {
  return (
    <>
      <div aria-hidden className="pointer-events-none mt-2 select-none blur-[5px]">
        <p className="leading-relaxed opacity-90">{summary}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[28, 36, 24].map((w) => (
            <span key={w} className="h-6 rounded-full bg-current opacity-15" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="mt-3 space-y-2">
          <span className="block h-2.5 w-3/4 rounded bg-current opacity-15" />
          <span className="block h-2.5 w-1/2 rounded bg-current opacity-15" />
        </div>
      </div>
      <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-black/5 px-3 py-1 text-xs font-medium">
        <Lock className="h-3 w-3" />
        {hint}
      </p>
    </>
  );
}
