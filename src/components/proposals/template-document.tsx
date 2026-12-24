// Web renderer for the design templates (Journey, Postcard, Noir, Expedition,
// Agenda). Hook-free so it renders on the server (client link), inside client
// trees (gallery, preview) and scaled down as a thumbnail. Styles live in
// templates.css under `.tp[data-t]`; layout adapts with container queries, so
// a scaled thumbnail lays out like a desktop page.

import "./templates.css";
import type { CSSProperties, ReactNode } from "react";
import { readDay, type ItineraryContent, type ItineraryDay } from "@/lib/ai";
import type { ProposalPricing } from "@/types";
import { taxRows } from "@/lib/proposal-taxes";
import { TEMPLATES, type DesignTemplateId } from "@/lib/templates";
import { templateFontVars } from "@/lib/template-fonts";
import { destinationPhoto } from "@/lib/destination-photos";
import {
  contourPaths,
  hashSeed,
  perforation,
  placeInitials,
  postmarkWaves,
  routeLayout,
  routeStops,
  type RouteStop,
} from "@/lib/template-motifs";
import {
  formatJourneyDuration,
  formatSegmentDate,
  formatSegmentTime,
  formatStopSummary,
} from "@/lib/segment-format";
import { validUntilOf } from "@/lib/proposal-validity";
import { hasYoungTravellers, partyFor, partyLabel, type TravelParty } from "@/lib/travel-party";

export type TemplateTrip = {
  destination: string;
  days: number;
  travelers: number;
  startDate: Date | string | null;
  travelType: string;
};

export type TemplateAgency = {
  name: string;
  logoUrl?: string | null;
  logoLight?: string | null;
  logoDark?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  terms?: string | null;
  gstin?: string | null;
  registeredAddress?: string | null;
};

export type TemplateSegment = {
  id: string;
  type: "FLIGHT" | "TRAIN";
  from: string;
  to: string;
  departureTime: Date | string;
  arrivalTime: Date | string;
  airline?: string | null;
  flightNumber?: string | null;
  trainName?: string | null;
  trainNumber?: string | null;
  stops?: string[] | null;
};

export type TemplateOptions = {
  showAtAGlance?: boolean;
  showInclusions?: boolean;
  showTerms?: boolean;
  showContactStrip?: boolean;
  showRegisteredFooter?: boolean;
  signatureNote?: string | null;
  tagline?: string | null;
  /** Agency cover style. Only "photo" (the default) shows the cover photo. */
  coverStyle?: "photo" | "gradient" | "solid" | null;
};

type Ctx = {
  t: DesignTemplateId;
  trip: TemplateTrip;
  start: Date | null;
  days: ItineraryDay[];
  summary: string;
  stops: RouteStop[];
  agency: TemplateAgency;
  recipient: string | null;
  version?: number;
  preparedAt?: string | null;
  validityDays: number;
  /** When the price holds until (never past the supplier's rates). */
  validUntil?: string | null;
  /** Cover photo, when the trip has one and the agency uses photo covers. */
  cover: string | null;
  /** Adults, children and infants, when known (see lib/travel-party). */
  party: TravelParty | null;
  opts: Required<Omit<TemplateOptions, "signatureNote" | "tagline" | "coverStyle">> & {
    signatureNote: string | null;
    tagline: string;
  };
};

const TZ = "Asia/Kolkata";
const DAY_MS = 86400000;

function toDate(d: Date | string | null | undefined): Date | null {
  if (!d) return null;
  const v = typeof d === "string" ? new Date(d) : d;
  return Number.isNaN(v.getTime()) ? null : v;
}
function fmt(d: Date, o: Intl.DateTimeFormatOptions) {
  return d.toLocaleDateString("en-IN", { ...o, timeZone: TZ });
}
function dayDate(start: Date | null, i: number) {
  return start ? new Date(start.getTime() + i * DAY_MS) : null;
}
function rangeLabel(start: Date | null, days: number) {
  if (!start) return "Dates flexible";
  const end = new Date(start.getTime() + (days - 1) * DAY_MS);
  return `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(end, { day: "numeric", month: "short", year: "numeric" })}`;
}
function inr(n: number) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
function nightsLabel(days: number) {
  const n = Math.max(0, days - 1);
  return `${days} days · ${n} night${n === 1 ? "" : "s"}`;
}
function cleanTitle(title: string) {
  return title.replace(/^day\s*\d+\s*[:\-–—]\s*/i, "").trim() || title;
}
function meals(day: ItineraryDay): string[] {
  const m = day.meals ?? {};
  return [m.breakfast && "Breakfast", m.lunch && "Lunch", m.dinner && "Dinner"].filter(Boolean) as string[];
}
function food(day: ItineraryDay): string | null {
  const t = day.foodNote?.trim();
  if (!t) return null;
  return /^(breakfast|lunch|dinner)( and | & |, )?/i.test(t) && t.length < 40 ? null : t;
}
function collectInclusions(it: ItineraryContent | null) {
  const inc = new Set<string>();
  const exc = new Set<string>();
  (it?.inclusions ?? []).forEach((s) => s.trim() && inc.add(s.trim()));
  (it?.exclusions ?? []).forEach((s) => s.trim() && exc.add(s.trim()));
  if (inc.size === 0) it?.days.forEach((d) => (d.inclusions ?? []).forEach((s) => s.trim() && inc.add(s.trim())));
  if (exc.size === 0) it?.days.forEach((d) => (d.exclusions ?? []).forEach((s) => s.trim() && exc.add(s.trim())));
  return { included: [...inc], excluded: [...exc] };
}

function Mark({ agency, onDark, size = 40 }: { agency: TemplateAgency; onDark?: boolean; size?: number }) {
  const logo = (onDark ? agency.logoLight : agency.logoDark) || agency.logoUrl || null;
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt={agency.name} className="tp-logo" style={{ height: size }} />;
  }
  return (
    <span className="tp-mono" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-label={agency.name}>
      {agency.name.trim().charAt(0).toUpperCase() || "T"}
    </span>
  );
}

function Brand({ c, onDark }: { c: Ctx; onDark?: boolean }) {
  return (
    <div className="tp-brand">
      <Mark agency={c.agency} onDark={onDark} />
      <div>
        <div className="tp-brand-name">{c.agency.name}</div>
        <div className="tp-brand-tag">{c.opts.tagline}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Journey

function RouteMap({ c, width = 640, height = 400 }: { c: Ctx; width?: number; height?: number }) {
  const { points, path } = routeLayout(c.stops.length, width, height, hashSeed(c.trip.destination + c.stops.map((s) => s.city).join()));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="tp-route" role="img" aria-label={`Route: ${c.stops.map((s) => s.city).join(" to ")}`}>
      <defs>
        <pattern id="tp-dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" className="tp-route-grid" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="url(#tp-dots)" />
      <path d={path} className="tp-route-glow" />
      <path d={path} className="tp-route-line" />
      {points.map((p, i) => {
        const s = c.stops[i];
        const above = i % 2 === 0;
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="15" className="tp-route-halo" />
            <circle cx={p.x} cy={p.y} r="10" className="tp-route-node" />
            <text x={p.x} y={p.y + 4} textAnchor="middle" className="tp-route-num">{i + 1}</text>
            <text x={p.x} y={above ? p.y - 26 : p.y + 36} textAnchor="middle" className="tp-route-city">{s.city}</text>
            <text x={p.x} y={above ? p.y - 44 : p.y + 52} textAnchor="middle" className="tp-route-nights">
              {s.nights} {s.nights === 1 ? "night" : "nights"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------- photos

/** Full-bleed cover photo; each design tints it in CSS. */
function CoverPhoto({ src }: { src: string | null }) {
  if (!src) return null;
  return (
    <div className="tp-cover-photo" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- agency uploads and samples; no fixed hosts */}
      <img src={src} alt="" decoding="async" />
    </div>
  );
}

function DayPhoto({ d, className }: { d: ItineraryDay; className: string }) {
  if (!d.imageUrl) return null;
  return (
    <div className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element -- agency uploads and samples; no fixed hosts */}
      <img src={d.imageUrl} alt={cleanTitle(d.title)} loading="lazy" decoding="async" />
    </div>
  );
}

function JourneyCover({ c }: { c: Ctx }) {
  return (
    <header className="tp-cover" data-photo={c.cover ? "" : undefined}>
      <CoverPhoto src={c.cover} />
      <div className="tp-cover-top">
        <Brand c={c} onDark />
        <div className="tp-ref">Itinerary{c.version ? ` · v${c.version}` : ""}</div>
      </div>
      <div className="tp-cover-grid">
        <div>
          <div className="tp-eyebrow">{c.recipient ? `Planned for ${c.recipient}` : `A ${c.trip.travelType.toLowerCase()} journey`}</div>
          <h1 className="tp-title">{c.trip.destination}</h1>
          <p className="tp-lead">{c.summary}</p>
          <div className="tp-facts">
            <div><span>When</span>{rangeLabel(c.start, c.trip.days)}</div>
            <div><span>Length</span>{nightsLabel(c.trip.days)}</div>
            <div><span>Travellers</span>{c.trip.travelers}</div>
          </div>
        </div>
        <div className="tp-route-card"><RouteMap c={c} /></div>
      </div>
      <ol className="tp-stops" aria-label="Stops">
        {c.stops.map((s, i) => (
          <li key={i}>
            <b>{String(i + 1).padStart(2, "0")}</b> {s.city}
            <small>{s.nights}N</small>
          </li>
        ))}
      </ol>
    </header>
  );
}

function JourneyDays({ c }: { c: Ctx }) {
  return (
    <section className="tp-sec">
      <SectionHead kicker="Day by day" title="Your route, one day at a time" />
      <div className="tp-timeline">
        {c.days.map((d, i) => {
          const date = dayDate(c.start, i);
          const moved = i > 0 && d.city && c.days[i - 1].city !== d.city;
          return (
            <article key={i} className="tp-tl-day" data-day={i + 1}>
              {moved && <div className="tp-tl-move">On to {d.city}</div>}
              <div className="tp-tl-node">{i + 1}</div>
              <div className={`tp-tl-card${d.imageUrl ? " has-photo" : ""}`}>
                <div className="tp-tl-body">
                <div className="tp-meta-line">
                  Day {String(i + 1).padStart(2, "0")}
                  {date && <> · {fmt(date, { weekday: "short", day: "numeric", month: "short" })}</>}
                  {d.city && <> · {d.city}</>}
                </div>
                <h3 className="tp-day-title">{cleanTitle(d.title)}</h3>
                {d.summary && <p className="tp-day-text">{d.summary}</p>}
                {(d.activities?.length ?? 0) > 0 && (
                  <ul className="tp-pills">{d.activities!.map((a, k) => <li key={k}>{a}</li>)}</ul>
                )}
                <DayExtras d={d} />
                </div>
                <DayPhoto d={d} className="tp-tl-photo" />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Postcard

function Stamp({ c }: { c: Ctx }) {
  const w = 132, h = 160;
  return (
    <svg viewBox={`-6 -6 ${w + 12} ${h + 12}`} className="tp-stamp" aria-hidden>
      <rect x="0" y="0" width={w} height={h} className="tp-stamp-paper" />
      {perforation(w, h, 10).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4.2" className="tp-stamp-hole" />)}
      <rect x="10" y="10" width={w - 20} height={h - 20} className="tp-stamp-face" />
      {c.cover && (
        <>
          <image href={c.cover} x="10" y="10" width={w - 20} height={h - 20} preserveAspectRatio="xMidYMid slice" />
          <rect x="10" y="10" width={w - 20} height={h - 20} className="tp-stamp-shade" />
        </>
      )}
      <text x={w / 2} y={h / 2 + 8} textAnchor="middle" className="tp-stamp-ini">{placeInitials(c.trip.destination)}</text>
      <text x={w / 2} y={h - 24} textAnchor="middle" className="tp-stamp-sub">{c.trip.days} DAYS</text>
      <text x={w / 2} y={30} textAnchor="middle" className="tp-stamp-sub">{c.trip.travelType.toUpperCase().slice(0, 14)}</text>
    </svg>
  );
}

function Postmark({ c }: { c: Ctx }) {
  const label = c.start ? fmt(c.start, { day: "2-digit", month: "short", year: "numeric" }).toUpperCase() : "BON VOYAGE";
  return (
    <svg viewBox="0 0 230 120" className="tp-postmark" aria-hidden>
      <circle cx="58" cy="60" r="48" className="tp-pm-ring" />
      <circle cx="58" cy="60" r="40" className="tp-pm-ring thin" />
      <text x="58" y="56" textAnchor="middle" className="tp-pm-text">{c.trip.destination.toUpperCase().slice(0, 12)}</text>
      <text x="58" y="72" textAnchor="middle" className="tp-pm-text small">{label}</text>
      <g transform="translate(112 38)">
        {postmarkWaves(112, 5, 9, 3).map((d, i) => <path key={i} d={d} className="tp-pm-wave" />)}
      </g>
    </svg>
  );
}

function PostcardCover({ c }: { c: Ctx }) {
  return (
    <header className="tp-cover">
      <div className="tp-cover-top">
        <Brand c={c} />
        <div className="tp-ref">Travel proposal{c.version ? ` · v${c.version}` : ""}</div>
      </div>
      <div className="tp-card-pc">
        <div className={`tp-pc-left${c.cover ? " has-photo" : ""}`}>
          <CoverPhoto src={c.cover} />
          <div className="tp-script">Greetings from</div>
          <h1 className="tp-title">{c.trip.destination}</h1>
          <div className="tp-pc-meta">{rangeLabel(c.start, c.trip.days)} · {nightsLabel(c.trip.days)} · {c.trip.travelers} travellers</div>
          <p className="tp-lead">{c.summary}</p>
        </div>
        <div className="tp-pc-right">
          <div className="tp-pc-stampwrap">
            <Postmark c={c} />
            <Stamp c={c} />
          </div>
          <div className="tp-pc-note">
            <p className="tp-hand">Dear {c.recipient || "traveller"},</p>
            <p className="tp-hand">Here is the {c.trip.travelType.toLowerCase()} we planned for you. Every day is below. Tell us what to change.</p>
            <p className="tp-hand sign">— {c.agency.name}</p>
          </div>
        </div>
      </div>
    </header>
  );
}

function PostcardDays({ c }: { c: Ctx }) {
  return (
    <section className="tp-sec">
      <SectionHead kicker="Day by day" title="A postcard for every day" />
      <div className="tp-pc-days">
        {c.days.map((d, i) => {
          const date = dayDate(c.start, i);
          return (
            <article key={i} className="tp-pc-day" data-day={i + 1}>
              <DayPhoto d={d} className="tp-pc-photo" />
              <div className="tp-pc-day-head">
                <span className="tp-pc-badge">Day {i + 1}</span>
                <span className="tp-pc-where">{d.city || c.trip.destination}</span>
                {date && <span className="tp-pc-date">{fmt(date, { weekday: "short", day: "numeric", month: "short" })}</span>}
              </div>
              <h3 className="tp-day-title">{cleanTitle(d.title)}</h3>
              {d.summary && <p className="tp-day-text">{d.summary}</p>}
              {(d.activities?.length ?? 0) > 0 && (
                <ul className="tp-dots">{d.activities!.map((a, k) => <li key={k}>{a}</li>)}</ul>
              )}
              <DayExtras d={d} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Noir

function DecoFrame() {
  return (
    <svg className="tp-deco" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <rect x="1" y="1" width="98" height="98" className="tp-deco-line" />
      <rect x="2.4" y="2.4" width="95.2" height="95.2" className="tp-deco-line thin" />
    </svg>
  );
}
function DecoCorner({ pos }: { pos: "tl" | "tr" | "bl" | "br" }) {
  return (
    <svg className={`tp-corner ${pos}`} viewBox="0 0 60 60" aria-hidden>
      {[14, 24, 34, 44].map((r) => <path key={r} d={`M0 ${r} A${r} ${r} 0 0 0 ${r} 0`} />)}
      <path d="M0 0 L22 22" />
    </svg>
  );
}

function NoirCover({ c }: { c: Ctx }) {
  return (
    <header className="tp-cover" data-photo={c.cover ? "" : undefined}>
      <CoverPhoto src={c.cover} />
      <DecoFrame />
      {(["tl", "tr", "bl", "br"] as const).map((p) => <DecoCorner key={p} pos={p} />)}
      <div className="tp-noir-inner">
        <div className="tp-noir-brand"><Mark agency={c.agency} onDark size={44} /><span>{c.agency.name}</span></div>
        <div>
          <div className="tp-eyebrow">A private journey{c.recipient ? ` for ${c.recipient}` : ""}</div>
          <h1 className="tp-title">{c.trip.destination}</h1>
          <div className="tp-rule" />
          <p className="tp-lead">{c.summary}</p>
        </div>
        <div className="tp-noir-facts">
          <div><span>Dates</span>{rangeLabel(c.start, c.trip.days)}</div>
          <div><span>Duration</span>{nightsLabel(c.trip.days)}</div>
          <div><span>Guests</span>{c.trip.travelers}</div>
        </div>
      </div>
    </header>
  );
}

function NoirDays({ c }: { c: Ctx }) {
  return (
    <section className="tp-sec">
      <SectionHead kicker="The itinerary" title="Day by day" />
      {c.opts.showAtAGlance && (
        <ol className="tp-noir-index">
          {c.days.map((d, i) => <li key={i}><b>{String(i + 1).padStart(2, "0")}</b>{d.city || cleanTitle(d.title)}</li>)}
        </ol>
      )}
      {c.days.map((d, i) => {
        const date = dayDate(c.start, i);
        return (
          <article key={i} className="tp-noir-day" data-day={i + 1}>
            <div className="tp-numeral" aria-hidden>{String(i + 1).padStart(2, "0")}</div>
            <div>
              <div className="tp-meta-line">
                {[d.city, date && fmt(date, { weekday: "long", day: "numeric", month: "long" })].filter(Boolean).join(" · ") || `Day ${i + 1}`}
              </div>
              <h3 className="tp-day-title">{cleanTitle(d.title)}</h3>
              <DayPhoto d={d} className="tp-noir-photo" />
              {d.summary && <p className="tp-day-text">{d.summary}</p>}
              {(d.activities?.length ?? 0) > 0 && (
                <ul className="tp-dashes">{d.activities!.map((a, k) => <li key={k}>{a}</li>)}</ul>
              )}
              <DayExtras d={d} />
            </div>
          </article>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------- Expedition

function Contours({ c }: { c: Ctx }) {
  const paths = contourPaths(hashSeed(c.trip.destination), 1000, 640, 9);
  return (
    <svg className="tp-contours" viewBox="0 0 1000 640" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

function ExpeditionCover({ c }: { c: Ctx }) {
  const experiences = c.days.reduce((n, d) => n + (d.activities?.length ?? 0), 0);
  const stats = [
    ["Days", String(c.trip.days).padStart(2, "0")],
    ["Stops", String(c.stops.length).padStart(2, "0")],
    ["Travellers", String(c.trip.travelers).padStart(2, "0")],
    ["Experiences", String(experiences).padStart(2, "0")],
  ];
  return (
    <header className="tp-cover" data-photo={c.cover ? "" : undefined}>
      <CoverPhoto src={c.cover} />
      <Contours c={c} />
      <div className="tp-cover-top">
        <Brand c={c} onDark />
        <div className="tp-tag">Expedition brief{c.version ? ` · v${c.version}` : ""}</div>
      </div>
      <div className="tp-exp-body">
        <div className="tp-eyebrow">{c.trip.travelType} · {rangeLabel(c.start, c.trip.days)}</div>
        <h1 className="tp-title">{c.trip.destination}</h1>
        <p className="tp-lead">{c.summary}</p>
      </div>
      <dl className="tp-stats">
        {stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </header>
  );
}

function ExpeditionDays({ c }: { c: Ctx }) {
  return (
    <section className="tp-sec">
      <SectionHead kicker="The route" title="Stage by stage" />
      <div className="tp-stages">
        {c.days.map((d, i) => {
          const date = dayDate(c.start, i);
          return (
            <article key={i} className="tp-stage" data-day={i + 1}>
              <aside className={`tp-stage-side${d.imageUrl ? " has-photo" : ""}`}>
                <DayPhoto d={d} className="tp-stage-photo" />
                <div className="tp-stage-no">Stage {String(i + 1).padStart(2, "0")}</div>
                <div className="tp-stage-city">{d.city || c.trip.destination}</div>
                {date && <div className="tp-stage-date">{fmt(date, { weekday: "short", day: "numeric", month: "short" })}</div>}
                {(d.activities?.length ?? 0) > 0 && <div className="tp-stage-count">{d.activities!.length} experiences</div>}
              </aside>
              <div className="tp-stage-main">
                <h3 className="tp-day-title">{cleanTitle(d.title)}</h3>
                {d.summary && <p className="tp-day-text">{d.summary}</p>}
                {(d.activities?.length ?? 0) > 0 && (
                  <ul className="tp-checks">{d.activities!.map((a, k) => <li key={k}>{a}</li>)}</ul>
                )}
                <DayExtras d={d} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Agenda

function AgendaCover({ c }: { c: Ctx }) {
  return (
    <header className="tp-cover">
      <div className="tp-agenda-bar">
        <Brand c={c} onDark />
        <div className="tp-ref">Travel programme{c.version ? ` · Ref v${c.version}` : ""}</div>
      </div>
      <div className="tp-agenda-head">
        <div>
          <div className="tp-eyebrow">{c.trip.travelType} programme</div>
          <h1 className="tp-title">{c.trip.destination}</h1>
          <p className="tp-lead">{c.summary}</p>
        </div>
        <dl className="tp-keyfacts">
          <div><dt>Dates</dt><dd>{rangeLabel(c.start, c.trip.days)}</dd></div>
          <div><dt>Duration</dt><dd>{nightsLabel(c.trip.days)}</dd></div>
          <div><dt>Travellers</dt><dd>{c.trip.travelers}</dd></div>
          {c.recipient && <div><dt>Prepared for</dt><dd>{c.recipient}</dd></div>}
        </dl>
      </div>
      {c.cover && (
        <div className="tp-agenda-photo" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element -- agency uploads and samples; no fixed hosts */}
          <img src={c.cover} alt="" decoding="async" />
        </div>
      )}
      {c.opts.showAtAGlance && c.days.length > 0 && (
        <div className="tp-table-wrap">
          <table className="tp-table">
            <thead><tr><th>Day</th><th>Date</th><th>Location</th><th>Highlights</th><th>Stay</th></tr></thead>
            <tbody>
              {c.days.map((d, i) => {
                const date = dayDate(c.start, i);
                return (
                  <tr key={i}>
                    <td className="tp-mono-num">{String(i + 1).padStart(2, "0")}</td>
                    <td>{date ? fmt(date, { day: "numeric", month: "short" }) : "—"}</td>
                    <td>{d.city || "—"}</td>
                    <td>{(d.activities ?? []).slice(0, 2).join(", ") || cleanTitle(d.title)}</td>
                    <td>{d.hotel || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </header>
  );
}

function AgendaDays({ c }: { c: Ctx }) {
  return (
    <section className="tp-sec">
      <SectionHead kicker="Schedule" title="Daily programme" />
      {c.days.map((d, i) => {
        const date = dayDate(c.start, i);
        const rows: [string, ReactNode][] = [];
        if (d.summary) rows.push(["Overview", d.summary]);
        if (d.activities?.length) rows.push(["Programme", <ol key="p" className="tp-ol">{d.activities.map((a, k) => <li key={k}>{a}</li>)}</ol>]);
        if (d.hotel) rows.push(["Accommodation", <>{d.hotel}{d.roomType ? ` · ${d.roomType}` : ""}</>]);
        if (meals(d).length) rows.push(["Meals", meals(d).join(", ")]);
        if (food(d)) rows.push(["Dining", food(d)]);
        if (d.transferNote?.trim()) rows.push(["Transfer", d.transferNote.trim()]);
        if (d.notes?.trim()) rows.push(["Notes", d.notes.trim()]);
        return (
          <article key={i} className="tp-agenda-day" data-day={i + 1}>
            <div className="tp-agenda-dayhead">
              <span className="tp-mono-num">Day {String(i + 1).padStart(2, "0")}</span>
              <span>{date ? fmt(date, { weekday: "long", day: "numeric", month: "long" }) : ""}</span>
              <span>{d.city || ""}</span>
            </div>
            <div className={`tp-agenda-body${d.imageUrl ? " has-photo" : ""}`}>
              <div>
                <h3 className="tp-day-title">{cleanTitle(d.title)}</h3>
                <dl className="tp-rows">
                  {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
              </div>
              <DayPhoto d={d} className="tp-agenda-dayphoto" />
            </div>
          </article>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------- shared

function DayExtras({ d }: { d: ItineraryDay }) {
  const m = meals(d);
  const f = food(d);
  const chips: ReactNode[] = [];
  if (d.hotel) chips.push(<span key="h" className="tp-chip"><b>Stay</b> {d.hotel}{d.roomType ? ` · ${d.roomType}` : ""}</span>);
  if (m.length) chips.push(<span key="m" className="tp-chip"><b>Meals</b> {m.join(", ")}</span>);
  const notes: ReactNode[] = [];
  if (f) notes.push(<p key="f"><b>Dining.</b> {f}</p>);
  if (d.transferNote?.trim()) notes.push(<p key="t"><b>Transfer.</b> {d.transferNote.trim()}</p>);
  if (d.notes?.trim()) notes.push(<p key="n"><b>Good to know.</b> {d.notes.trim()}</p>);
  if (!chips.length && !notes.length) return null;
  return (
    <div className="tp-extras">
      {chips.length > 0 && <div className="tp-chips">{chips}</div>}
      {notes.length > 0 && <div className="tp-notes">{notes}</div>}
    </div>
  );
}

function SectionHead({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="tp-sec-head">
      <div className="tp-kicker">{kicker}</div>
      <h2 className="tp-sec-title">{title}</h2>
    </div>
  );
}

function GettingThere({ segments }: { segments: TemplateSegment[] }) {
  return (
    <section className="tp-sec tp-sec-tight">
      <SectionHead kicker="Getting there" title="Flights and trains" />
      <div className="tp-legs">
        {segments.map((s) => {
          const id = s.type === "FLIGHT"
            ? [s.airline, s.flightNumber].filter(Boolean).join(" · ")
            : [s.trainName, s.trainNumber].filter(Boolean).join(" · ");
          const stops = formatStopSummary(s.stops ?? [], s.type, s.flightNumber);
          const dur = formatJourneyDuration(s.departureTime, s.arrivalTime);
          return (
            <div key={s.id} className="tp-leg">
              <div className="tp-leg-kind">{s.type === "FLIGHT" ? "Flight" : "Train"}</div>
              <div className="tp-leg-route">{s.from} <span>→</span> {s.to}</div>
              <div className="tp-leg-meta">
                {formatSegmentDate(s.departureTime)} · {formatSegmentTime(s.departureTime)} – {formatSegmentTime(s.arrivalTime)}
                {dur ? ` · ${dur}` : ""}{stops ? ` · ${stops}` : ""}{id ? ` · ${id}` : ""}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Inclusions({ included, excluded }: { included: string[]; excluded: string[] }) {
  return (
    <section className="tp-sec tp-sec-tight">
      <SectionHead kicker="The fine print" title="What's included" />
      <div className="tp-inc">
        {included.length > 0 && (
          <div>
            <div className="tp-inc-h">Included</div>
            <ul className="tp-inc-list yes">{included.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
        {excluded.length > 0 && (
          <div>
            <div className="tp-inc-h">Not included</div>
            <ul className="tp-inc-list no">{excluded.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
      </div>
    </section>
  );
}

function Investment({ pricing, c }: { pricing: ProposalPricing; c: Ctx }) {
  const tax = taxRows(pricing.taxes, inr);
  const validUntil = validUntilOf(c);
  return (
    <section className="tp-sec tp-invest">
      <SectionHead kicker="Your investment" title="Trip price" />
      <div className="tp-invest-grid">
        <div className="tp-invest-total">
          <div className="tp-invest-label">Total for {c.party ? partyLabel(c.party) : `${pricing.travelers} ${pricing.travelers === 1 ? "traveller" : "travellers"}`}</div>
          <div className="tp-invest-amount">{inr(pricing.total)}</div>
          {/* Children's prices differ: a per-person figure would mislead. */}
          {hasYoungTravellers(c.party) ? null : <div className="tp-invest-pp">{inr(pricing.perPerson)} per person</div>}
          {tax.short && <div className="tp-invest-tax">{tax.short}</div>}
          {validUntil && <div className="tp-invest-valid">Price valid until {fmt(validUntil, { day: "numeric", month: "short", year: "numeric" })}</div>}
        </div>
        <dl className="tp-invest-lines">
          {pricing.categories.map((l) => (
            <div key={l.category}><dt>{l.label}</dt><dd>{inr(l.amount)}</dd></div>
          ))}
          <div className={tax.rows.length ? "sub" : "sum"}><dt>{tax.rows.length ? "Package total" : "Total"}</dt><dd>{inr(pricing.total)}</dd></div>
          {tax.rows.map((r) => (
            <div key={r.key} className={r.strong ? "sum" : undefined}><dt>{r.label}</dt><dd>{r.amount == null ? "On your invoice" : inr(r.amount)}</dd></div>
          ))}
        </dl>
      </div>
      {tax.footnote && <p className="tp-invest-foot">{tax.footnote}</p>}
    </section>
  );
}

function Terms({ terms }: { terms: string }) {
  return (
    <section className="tp-sec tp-sec-tight">
      <SectionHead kicker="Terms" title="Booking terms" />
      <p className="tp-terms">{terms}</p>
    </section>
  );
}

function Closing({ c }: { c: Ctx }) {
  const contacts = [c.agency.phone, c.agency.email, c.agency.website].filter(Boolean) as string[];
  return (
    <footer className="tp-closing">
      <Mark agency={c.agency} onDark={c.t !== "postcard"} size={48} />
      <div className="tp-closing-title">{c.opts.signatureNote || "We would love to make this trip happen for you."}</div>
      <div className="tp-closing-name">{c.agency.name}</div>
      {c.opts.showContactStrip && contacts.length > 0 && (
        <div className="tp-closing-contacts">{contacts.map((x) => <span key={x}>{x}</span>)}</div>
      )}
      {c.opts.showRegisteredFooter && (c.agency.gstin || c.agency.registeredAddress) && (
        <div className="tp-closing-legal">
          {[c.agency.registeredAddress, c.agency.gstin && `GSTIN ${c.agency.gstin}`].filter(Boolean).join(" · ")}
        </div>
      )}
    </footer>
  );
}

const COVERS: Record<DesignTemplateId, (p: { c: Ctx }) => ReactNode> = {
  journey: JourneyCover,
  postcard: PostcardCover,
  noir: NoirCover,
  expedition: ExpeditionCover,
  agenda: AgendaCover,
};
const DAYS: Record<DesignTemplateId, (p: { c: Ctx }) => ReactNode> = {
  journey: JourneyDays,
  postcard: PostcardDays,
  noir: NoirDays,
  expedition: ExpeditionDays,
  agenda: AgendaDays,
};

export function TemplateDocument({
  template,
  trip,
  itinerary,
  pricing,
  segments = [],
  agency,
  recipientName,
  meta,
  options,
  coverOnly = false,
}: {
  template: DesignTemplateId;
  trip: TemplateTrip;
  itinerary: ItineraryContent | null;
  pricing: ProposalPricing | null;
  segments?: TemplateSegment[];
  agency?: TemplateAgency | null;
  recipientName?: string | null;
  meta?: { version?: number; preparedAt?: string | null; validityDays?: number; validUntil?: string | null };
  options?: TemplateOptions;
  /** Render only the cover (gallery thumbnails). */
  coverOnly?: boolean;
}) {
  const days = (itinerary?.days ?? []).map((d) => readDay(d));
  const def = TEMPLATES[template];
  const c: Ctx = {
    t: template,
    trip,
    start: toDate(trip.startDate),
    days,
    summary:
      itinerary?.summary?.trim() ||
      `A ${trip.days}-day ${trip.travelType.toLowerCase()} journey through ${trip.destination}, planned day by day.`,
    stops: routeStops(days, trip.destination),
    agency: agency ?? { name: "Your agency" },
    recipient: recipientName?.trim() || null,
    version: meta?.version,
    preparedAt: meta?.preparedAt ?? null,
    validityDays: meta?.validityDays ?? 14,
    validUntil: meta?.validUntil ?? null,
    party: partyFor(itinerary, trip.travelers),
    cover:
      (options?.coverStyle ?? "photo") === "photo"
        ? itinerary?.coverImageUrl?.trim() || destinationPhoto(trip.destination)
        : null,
    opts: {
      showAtAGlance: options?.showAtAGlance ?? true,
      showInclusions: options?.showInclusions ?? true,
      showTerms: options?.showTerms ?? true,
      showContactStrip: options?.showContactStrip ?? true,
      showRegisteredFooter: options?.showRegisteredFooter ?? true,
      signatureNote: options?.signatureNote?.trim() || null,
      tagline: options?.tagline?.trim() || "Crafted travel",
    },
  };
  const p = def.palette;
  const style = {
    "--tp-surface": p.surface,
    "--tp-accent": p.accent,
    "--tp-paper": p.paper,
    "--tp-ink": p.ink,
    "--tp-muted": p.muted,
    "--tp-card": p.card,
    "--tp-on-surface": p.onSurface,
  } as CSSProperties;
  const Cover = COVERS[template];
  const Days = DAYS[template];
  const { included, excluded } = collectInclusions(itinerary);
  const terms = agency?.terms?.trim();

  return (
    <div className={`tp ${templateFontVars}`} data-t={template} data-cover-only={coverOnly || undefined} style={style}>
      <Cover c={c} />
      {!coverOnly && (
        <>
          {segments.length > 0 && <GettingThere segments={segments} />}
          {days.length > 0 && <Days c={c} />}
          {c.opts.showInclusions && (included.length > 0 || excluded.length > 0) && (
            <Inclusions included={included} excluded={excluded} />
          )}
          {pricing && <Investment pricing={pricing} c={c} />}
          {c.opts.showTerms && terms && <Terms terms={terms} />}
          <Closing c={c} />
        </>
      )}
    </div>
  );
}
