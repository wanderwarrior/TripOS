"use client";

import { motion } from "framer-motion";
import {
  Building2,
  Calendar,
  Check,
  Compass,
  Eye,
  Map,
  MapPin,
  Plane,
  Train,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { TravelSegment } from "@prisma/client";
import { readDay, type ItineraryContent, type ItineraryDay } from "@/lib/ai";
import type { ProposalPricing } from "@/types";
import { taxRows } from "@/lib/proposal-taxes";
import { addDays, formatINR } from "@/lib/utils";
import { TemplateDocument } from "@/components/proposals/template-document";
import { isLegacyTemplate, type TemplateId } from "@/lib/templates";
import { destinationPhoto } from "@/lib/destination-photos";
import {
  formatJourneyDuration,
  formatSegmentDate,
  formatSegmentTime,
  formatStopSummary,
} from "@/lib/segment-format";
import { validUntilOf } from "@/lib/proposal-validity";
import { hasYoungTravellers, partyFor, partyLabel, type TravelParty } from "@/lib/travel-party";

type Trip = {
  destination: string;
  days: number;
  travelers: number;
  startDate: Date | string | null;
  travelType: string;
};

export type ProposalAgency = {
  name: string;
  logoUrl?: string | null;
  /** Surface-specific marks. Light reverses onto dark surfaces, dark sits on
   * light pages. Each falls back to logoUrl, then the monogram. */
  logoLight?: string | null;
  logoDark?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  /** Free-text terms & conditions / cancellation policy. */
  terms?: string | null;
  /** Shown in the registered footer for legitimacy. */
  gstin?: string | null;
  registeredAddress?: string | null;
};

export type ProposalMeta = {
  version?: number;
  /** ISO date the proposal was prepared — drives the validity line. */
  preparedAt?: string | null;
  /** Days the quoted price holds. Defaults to 14. */
  validityDays?: number;
  /** When the price holds until (never past the supplier's rates); wins over the days. */
  validUntil?: string | null;
};

export type ProposalTheme = "classic" | "editorial" | "minimal";
export type ProposalCoverStyle = "photo" | "gradient" | "solid";

/** Per-agency look + content toggles for the customer-facing proposal. */
export type ProposalBranding = {
  theme?: ProposalTheme;
  /** Hex colour. Falls back to the sand token when null/undefined. */
  accentColor?: string | null;
  /** Dark surface (cover/price/closing). Falls back to the navy token. */
  surfaceColor?: string | null;
  /** Light tint (content pages). Falls back to the ivory token. */
  tintColor?: string | null;
  coverStyle?: ProposalCoverStyle;
  showAtAGlance?: boolean;
  showInclusions?: boolean;
  showTerms?: boolean;
  /** Short brand tagline under the logo on the cover. */
  tagline?: string | null;
  showContactStrip?: boolean;
  showRegisteredFooter?: boolean;
  signatureNote?: string | null;
  /** Stamp the agency logo on every major section header. */
  repeatLogo?: boolean;
};

type ResolvedBranding = {
  theme: ProposalTheme;
  accent: string; // always a concrete colour, falls back to sand token
  surface: string;
  tint: string;
  coverStyle: ProposalCoverStyle;
  showAtAGlance: boolean;
  showInclusions: boolean;
  showTerms: boolean;
  tagline: string;
  showContactStrip: boolean;
  showRegisteredFooter: boolean;
  signatureNote: string | null;
  repeatLogo: boolean;
};

const SAND_ACCENT = "#C8A96A";
const DEFAULT_SURFACE = "#0C1620";
const DEFAULT_TINT = "#FAF7F0";
const DEFAULT_TAGLINE = "Crafted travel";

function resolveBranding(b?: ProposalBranding | null): ResolvedBranding {
  return {
    theme: b?.theme ?? "classic",
    accent: b?.accentColor?.trim() || SAND_ACCENT,
    surface: b?.surfaceColor?.trim() || DEFAULT_SURFACE,
    tint: b?.tintColor?.trim() || DEFAULT_TINT,
    // Minimal forces a flat cover (no photo hero — that's the whole point).
    coverStyle: b?.theme === "minimal" ? "solid" : b?.coverStyle ?? "photo",
    showAtAGlance: b?.showAtAGlance ?? true,
    showInclusions: b?.showInclusions ?? true,
    showTerms: b?.showTerms ?? true,
    tagline: b?.tagline?.trim() || DEFAULT_TAGLINE,
    showContactStrip: b?.showContactStrip ?? true,
    showRegisteredFooter: b?.showRegisteredFooter ?? true,
    signatureNote: b?.signatureNote?.trim() || null,
    repeatLogo: b?.repeatLogo ?? true,
  };
}

/** Monogram "seal" — agency logo if present, else the initial in Playfair. */
function Seal({
  logoUrl,
  agencyName,
  className = "",
  style,
}: {
  logoUrl?: string | null;
  agencyName: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  // With a logo we drop the circular badge crop: let width track the logo's
  // natural aspect (height stays fixed) so the full mark shows, uncropped.
  const sealStyle: React.CSSProperties | undefined = logoUrl
    ? { ...style, width: "auto", background: "transparent" }
    : style;
  return (
    <span
      className={`seal ${logoUrl ? "has-logo" : ""} ${className}`.trim()}
      style={sealStyle}
      aria-label={agencyName}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={agencyName} />
      ) : (
        agencyName.charAt(0).toUpperCase()
      )}
    </span>
  );
}

function fmtFull(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function fmtDayLabel(d: Date): string {
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function dateRangeOf(startDate: Date | null, days: number): string {
  if (!startDate) return "Dates flexible";
  const end = addDays(startDate, days - 1);
  return `${startDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  })} – ${fmtFull(end)}`;
}

export function PreviewRenderer({
  trip,
  itinerary,
  pricing,
  segments = [],
  agency,
  meta,
  branding,
  recipientName,
  template,
  coverOnly = false,
}: {
  trip: Trip;
  itinerary: ItineraryContent | null;
  pricing: ProposalPricing | null;
  segments?: TravelSegment[];
  agency?: ProposalAgency | null;
  meta?: ProposalMeta;
  branding?: ProposalBranding | null;
  /** "Prepared for {name}" on the cover — optional. */
  recipientName?: string | null;
  /** Design template. Classic/editorial/minimal use the agency colours. */
  template?: TemplateId | null;
  /** Render only the cover (gallery thumbnails). */
  coverOnly?: boolean;
}) {
  if (template && !isLegacyTemplate(template)) {
    return (
      <TemplateDocument
        template={template}
        trip={trip}
        itinerary={itinerary}
        pricing={pricing}
        segments={segments}
        agency={agency}
        recipientName={recipientName}
        meta={meta}
        options={branding ?? undefined}
        coverOnly={coverOnly}
      />
    );
  }
  if (template) branding = { ...(branding ?? {}), theme: template };
  const normalized: ItineraryContent | null = itinerary
    ? { ...itinerary, days: itinerary.days.map((d) => readDay(d)) }
    : null;

  const startDate = trip.startDate ? new Date(trip.startDate) : null;
  const party = partyFor(itinerary, trip.travelers);
  const agencyName = agency?.name?.trim() || "tripOS";
  const b = resolveBranding(branding);
  // Smart logo fallback: variant → primary → monogram (handled by <Seal>).
  const lightLogo = agency?.logoLight || agency?.logoUrl || null;
  const darkLogo = agency?.logoDark || agency?.logoUrl || null;

  const { included, excluded } = collectInclusions(normalized);

  const themeStyle = {
    ["--proposal-accent" as string]: b.accent,
    ["--proposal-surface" as string]: b.surface,
    ["--proposal-tint" as string]: b.tint,
  } as React.CSSProperties;

  return (
    <div className="pp theme-light" data-theme={b.theme} data-cover-only={coverOnly || undefined} style={themeStyle}>
      <Cover
        trip={trip}
        startDate={startDate}
        // No cover uploaded? Use our photo of the destination (if we have one).
        coverImageUrl={normalized?.coverImageUrl?.trim() || destinationPhoto(trip.destination)}
        agency={agency ?? null}
        agencyName={agencyName}
        // Minimal has a light cover, so it takes the logo made for light backgrounds.
        logoUrl={b.theme === "minimal" ? darkLogo : lightLogo}
        version={meta?.version}
        branding={b}
        recipientName={recipientName ?? null}
        party={party}
      />

      {!coverOnly && <>
      <Overview
        trip={trip}
        summary={normalized?.summary}
        itinerary={normalized}
        agencyName={agencyName}
        logoUrl={darkLogo}
        showIndex={b.showAtAGlance}
        validUntil={validUntilOf(meta)}
      />

      {segments.length > 0 && (
        <GettingThere segments={segments} />
      )}

      {normalized && normalized.days.length > 0 && (
        <DayByDay itinerary={normalized} startDate={startDate} />
      )}

      {b.showInclusions && (included.length > 0 || excluded.length > 0) && (
        <Inclusions included={included} excluded={excluded} />
      )}

      {pricing && <Investment pricing={pricing} meta={meta} party={party} />}

      {b.showTerms && agency?.terms?.trim() ? (
        <Terms terms={agency.terms} />
      ) : null}

      <Closing
        agency={agency}
        agencyName={agencyName}
        logoUrl={lightLogo}
        signatureNote={b.signatureNote}
        showRegisteredFooter={b.showRegisteredFooter}
      />
      </>}
    </div>
  );
}

const reveal = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
};

// ---------------------------------------------------------------------------
// Cover
// ---------------------------------------------------------------------------

function Cover({
  trip,
  startDate,
  coverImageUrl,
  agency,
  agencyName,
  logoUrl,
  version,
  branding,
  recipientName,
  party,
}: {
  trip: Trip;
  startDate: Date | null;
  coverImageUrl: string | null;
  agency: ProposalAgency | null;
  agencyName: string;
  logoUrl: string | null;
  version?: number;
  branding: ResolvedBranding;
  recipientName: string | null;
  party: TravelParty | null;
}) {
  const hasCover = !!coverImageUrl && branding.coverStyle === "photo";
  const range = dateRangeOf(startDate, trip.days);
  const contacts = branding.showContactStrip
    ? [agency?.phone, agency?.email, agency?.website].filter(Boolean)
    : [];

  return (
    <motion.header
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="pp-cover"
    >
      {hasCover && (
        // Real <img> (not a CSS bg) so it survives "Save as PDF".
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverImageUrl!} alt="" className="cover-img" aria-hidden />
      )}
      <div className="scrim" />
      <div className="glow" />
      <div className="pp-cover-inner">
        <div className="cover-top">
          <div className="cover-brand">
            <Seal
              logoUrl={logoUrl}
              agencyName={agencyName}
              style={{
                width: 52,
                height: 52,
                fontSize: 16,
                background: "rgba(255,255,255,.05)",
              }}
            />
            <div>
              <div className="cover-word">{agencyName.toUpperCase()}</div>
              <div className="cover-tag">{branding.tagline}</div>
            </div>
          </div>
          <div className="cover-vrow">
            <div className="l">Travel Proposal</div>
            <div className="v">
              {version ? `v${version} · ` : ""}
              {range}
            </div>
          </div>
        </div>

        <div className="cover-headline">
          <div className="cover-kicker">
            A journey for {trip.travelers}
          </div>
          <div className="cover-title">{trip.destination}</div>
          <div className="cover-sub">
            A {trip.days}-day {trip.travelType.toLowerCase()} journey, planned
            day by day.
          </div>
          {recipientName ? (
            <div className="cover-prepared">
              Prepared for <b>{recipientName}</b>
            </div>
          ) : null}

          <div className="cover-meta">
            <div className="cmeta">
              <div className="l">
                <Calendar /> Duration
              </div>
              <div className="v">
                {trip.days}
                <small> days</small> / {Math.max(0, trip.days - 1)}
                <small> nights</small>
              </div>
            </div>
            <div className="cmeta">
              <div className="l">
                <MapPin /> Travel dates
              </div>
              <div className="v">{range}</div>
            </div>
            <div className="cmeta">
              <div className="l">
                <Users /> Travellers
              </div>
              <div className="v">
                {party && hasYoungTravellers(party) ? (
                  <>
                    {party.adults}
                    <small> {party.adults === 1 ? "adult" : "adults"} · </small>
                    {party.children + party.infants}
                    <small> {party.children + party.infants === 1 ? "child" : "children"}</small>
                  </>
                ) : (
                  <>
                    {trip.travelers}
                    <small> guests</small>
                  </>
                )}
              </div>
            </div>
            <div className="cmeta">
              <div className="l">
                <Compass /> Style
              </div>
              <div className="v">{trip.travelType}</div>
            </div>
          </div>

          {contacts.length > 0 && (
            <div className="cover-contact">
              {contacts.map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.header>
  );
}

// ---------------------------------------------------------------------------
// Overview — drop-cap lead + dotted itinerary index
// ---------------------------------------------------------------------------

function Overview({
  trip,
  summary,
  itinerary,
  agencyName,
  logoUrl,
  showIndex,
  validUntil,
}: {
  trip: Trip;
  summary?: string;
  itinerary: ItineraryContent | null;
  agencyName: string;
  logoUrl: string | null;
  showIndex: boolean;
  validUntil: Date | null;
}) {
  const lead =
    summary?.trim() ||
    `A ${trip.days}-day ${trip.travelType.toLowerCase()} journey across ${trip.destination}, planned day by day below.`;
  const hasIndex = showIndex && itinerary && itinerary.days.length > 0;

  return (
    <motion.section {...reveal} className="pp-sec">
      <div className="sec-kicker">
        <span className="eyb gold">The Overview</span>
        <span className="ln" />
        <Seal
          logoUrl={logoUrl}
          agencyName={agencyName}
          className="on-light"
          style={{ width: 30, height: 30, fontSize: 12 }}
        />
      </div>
      <div className={hasIndex ? "ov-grid" : ""}>
        <div>
          <p className="ov-lead">{lead}</p>
          <p className="ov-note">
            This itinerary is fully bespoke and can be tuned to your pace — add
            a day, soften the early starts, or upgrade a suite.
            {validUntil ? ` Pricing on the final pages holds until ${fmtFull(validUntil)}.` : null}
          </p>
        </div>
        {hasIndex && (
          <div>
            <div className="eyb" style={{ marginBottom: 16 }}>
              The Itinerary
            </div>
            <div className="ov-index">
              {itinerary!.days.map((d, i) => (
                <div className="ov-row" key={i}>
                  <span className="num">{String(i + 1).padStart(2, "0")}</span>
                  <span className="place">
                    {d.city || stripDayPrefix(d.title) || `Day ${i + 1}`}
                  </span>
                  <span className="dots" />
                  <span className="stay">{d.hotel || "—"}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
}

// ---------------------------------------------------------------------------
// Getting there (travel segments)
// ---------------------------------------------------------------------------

function GettingThere({ segments }: { segments: TravelSegment[] }) {
  const flights = segments.filter((s) => s.type === "FLIGHT");
  const trains = segments.filter((s) => s.type === "TRAIN");
  return (
    <motion.section {...reveal} className="pp-sec tight">
      <div className="sec-kicker">
        <span className="eyb gold">Getting There</span>
        <span className="ln" />
      </div>
      <div className="inc-grid">
        {flights.length > 0 && (
          <SegmentGroup
            title="Flights"
            icon={<Plane />}
            segments={flights}
          />
        )}
        {trains.length > 0 && (
          <SegmentGroup title="Trains" icon={<Train />} segments={trains} />
        )}
      </div>
    </motion.section>
  );
}

function SegmentGroup({
  title,
  icon,
  segments,
}: {
  title: string;
  icon: React.ReactNode;
  segments: TravelSegment[];
}) {
  const time = formatSegmentTime;
  return (
    <div>
      <div className="exp-h" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {icon}
        {title}
      </div>
      <div className="exp-list">
        {segments.map((s) => {
          const isFlight = s.type === "FLIGHT";
          const id = isFlight
            ? [s.airline, s.flightNumber].filter(Boolean).join(" · ")
            : [s.trainName, s.trainNumber].filter(Boolean).join(" · ");
          const dep = new Date(s.departureTime);
          const arr = new Date(s.arrivalTime);
          const duration = formatJourneyDuration(dep, arr);
          const stopSummary = formatStopSummary(
            s.stops,
            s.type,
            s.flightNumber
          );
          return (
            <div key={s.id} style={{ paddingBottom: 8 }}>
              <div className="day-title" style={{ fontSize: 18 }}>
                {s.from} <span style={{ color: "var(--gold-deep)" }}>→</span>{" "}
                {s.to}
              </div>
              {id ? (
                <div className="day-pin" style={{ marginTop: 6 }}>
                  {id}
                </div>
              ) : null}
              <div
                className="ppmono"
                style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}
              >
                Day {s.dayNumber} · {formatSegmentDate(dep)} · {time(dep)} →{" "}
                {time(arr)}
              </div>
              {duration && (
                <div
                  className="ppmono"
                  style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}
                >
                  {duration}
                </div>
              )}
              {stopSummary && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--gold-deep)",
                    marginTop: 2,
                  }}
                >
                  {stopSummary}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Day by day
// ---------------------------------------------------------------------------

function DayByDay({
  itinerary,
  startDate,
}: {
  itinerary: ItineraryContent;
  startDate: Date | null;
}) {
  // Photo placeholders exist only to keep visual rhythm alongside real day
  // photos. If no day has an image, suppress them entirely so an image-free
  // proposal reads clean rather than full of empty slots.
  const hasDayImages = itinerary.days.some((d) => !!d.imageUrl);
  return (
    <section className="pp-sec" style={{ background: "var(--paper)" }}>
      <div className="sec-kicker">
        <span className="eyb gold">The Journey</span>
        <span className="ln" />
      </div>
      <h2 className="sec-h" style={{ marginBottom: 8 }}>
        Day by day
      </h2>
      <div style={{ marginTop: 16 }}>
        {itinerary.days.map((day, i) => (
          <DayBlock
            key={i}
            day={day}
            index={i}
            startDate={startDate}
            allowPlaceholder={hasDayImages}
          />
        ))}
      </div>
    </section>
  );
}

function DayBlock({
  day,
  index,
  startDate,
  allowPlaceholder,
}: {
  day: ItineraryDay;
  index: number;
  startDate: Date | null;
  allowPlaceholder: boolean;
}) {
  const rawFood = day.foodNote?.trim() || day.food?.trim() || null;
  const foodText = isGenericMealNote(rawFood) ? null : rawFood;
  const dateLabel = startDate ? fmtDayLabel(addDays(startDate, index)) : null;
  const activities = day.activities ?? [];
  const showPhoto = !!day.imageUrl;
  // Striped placeholder reads as a deliberate location slot — only on days
  // that have real content, never on a bare arrival/departure leg, and never
  // at all when the proposal has no day photos to sit alongside.
  const showPlaceholder =
    allowPlaceholder && !day.imageUrl && activities.length >= 2;

  return (
    <motion.article {...reveal} className="day" data-day={index + 1}>
      <div className="day-rail">
        <div className="day-num">{String(index + 1).padStart(2, "0")}</div>
        {dateLabel && <div className="day-date">{dateLabel}</div>}
        {day.city && (
          <div className="day-pin">
            <MapPin /> {day.city}
          </div>
        )}
        {day.meals && hasAnyMeal(day.meals) && (
          <div className="day-meals">
            {day.meals.breakfast && <span className="mchip">Breakfast</span>}
            {day.meals.lunch && <span className="mchip">Lunch</span>}
            {day.meals.dinner && <span className="mchip">Dinner</span>}
          </div>
        )}
      </div>
      <div className="day-body">
        <h3 className="day-title">{stripDayPrefix(day.title)}</h3>
        {day.summary?.trim() && <p className="day-text">{day.summary.trim()}</p>}

        {showPhoto && (
          <>
            <div className="day-img">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={day.imageUrl!} alt={day.title} />
            </div>
            {day.city && <div className="day-cap">{day.city}</div>}
          </>
        )}
        {showPlaceholder && (
          <div className="day-img ph">
            <div className="img-ph">
              <Eye />
              <span>Photo{day.city ? ` · ${day.city}` : ""}</span>
            </div>
          </div>
        )}

        {activities.length > 0 && (
          <div className="exp">
            <div className="exp-h">Experiences &amp; highlights</div>
            <div className="exp-list">
              {activities.map((e, i) => (
                <div className="exp-item" key={i}>
                  <span className="bull" />
                  {e}
                </div>
              ))}
            </div>
          </div>
        )}

        {day.hotel && (
          <div className="stay-card">
            <span className="ic">
              <Building2 />
            </span>
            <div>
              <div className="l">Where you&apos;ll stay</div>
              <div className="v">
                {day.hotel}
                {day.roomType && <small> · {day.roomType}</small>}
              </div>
            </div>
          </div>
        )}

        {foodText && (
          <div className="callout">
            <div className="ch">
              <UtensilsCrossed /> Dining
            </div>
            <p>{foodText}</p>
          </div>
        )}
        {day.transferNote?.trim() && (
          <div className="callout ivory">
            <div className="ch">
              <Map /> Transfer
            </div>
            <p>{day.transferNote.trim()}</p>
          </div>
        )}
        {day.notes?.trim() && (
          <div className="callout ivory">
            <div className="ch">
              <Compass /> Good to know
            </div>
            <p>{day.notes.trim()}</p>
          </div>
        )}
      </div>
    </motion.article>
  );
}

// ---------------------------------------------------------------------------
// Inclusions
// ---------------------------------------------------------------------------

function Inclusions({
  included,
  excluded,
}: {
  included: string[];
  excluded: string[];
}) {
  return (
    <motion.section {...reveal} className="pp-sec">
      <div className="sec-kicker">
        <span className="eyb gold">The Fine Print</span>
        <span className="ln" />
      </div>
      <h2 className="sec-h" style={{ marginBottom: 36 }}>
        What&apos;s included
      </h2>
      <div className="inc-grid">
        {included.length > 0 && (
          <div>
            <div className="inc-h in">Your package includes</div>
            {included.map((it, i) => (
              <div className="inc-item in" key={i}>
                <Check /> {it}
              </div>
            ))}
          </div>
        )}
        {excluded.length > 0 && (
          <div>
            <div className="inc-h ex">Not included</div>
            {excluded.map((it, i) => (
              <div className="inc-item ex" key={i}>
                <X /> {it}
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.section>
  );
}

// ---------------------------------------------------------------------------
// Investment — customer-safe: selling totals only, no cost/markup/profit.
// ---------------------------------------------------------------------------

function Investment({
  pricing,
  meta,
  party,
}: {
  pricing: ProposalPricing;
  meta?: ProposalMeta;
  party: TravelParty | null;
}) {
  const validUntil = validUntilOf(meta);
  const tax = taxRows(pricing.taxes, formatINR);

  return (
    <motion.section
      {...reveal}
      className="pp-sec pp-invest"
      style={{ scrollMarginTop: 40 }}
    >
      <div className="glow" />
      <div className="invest-grid">
        <div>
          <div className="invest-eyb">The Investment</div>
          <div className="invest-total">{formatINR(pricing.total)}</div>
          {/* Children's prices differ: a per-person figure would mislead. */}
          {hasYoungTravellers(party) ? (
            <div className="invest-pp">For {partyLabel(party!)}</div>
          ) : pricing.travelers > 1 ? (
            <div className="invest-pp">
              {formatINR(pricing.perPerson)} per person ·{" "}
              {party ? partyLabel(party) : `${pricing.travelers} travellers`}
            </div>
          ) : null}
          {tax.short && <div className="invest-pp">{tax.short}</div>}
          <p className="invest-valid">
            All amounts in Indian Rupees, inclusive of applicable service
            charges{tax.rows.length ? "; taxes are listed separately" : ""}.
            {validUntil
              ? ` This quotation is valid until ${fmtFull(validUntil)}.`
              : ""}
          </p>
        </div>
        {pricing.categories.length > 0 && (
          <div className="invest-break">
            <div className="brk-h">How it breaks down</div>
            {pricing.categories.map((c) => (
              <div className="brk-row" key={c.category}>
                <span className="c">{c.label}</span>
                <span className="a">{formatINR(c.amount)}</span>
              </div>
            ))}
            <div className={tax.rows.length ? "brk-row" : "brk-total"}>
              <span className="c">Total package</span>
              <span className="a">{formatINR(pricing.total)}</span>
            </div>
            {tax.rows.map((r) => (
              <div key={r.key} className={r.strong ? "brk-total" : "brk-row"}>
                <span className="c">{r.label}</span>
                <span className="a">{r.amount == null ? "On your invoice" : formatINR(r.amount)}</span>
              </div>
            ))}
            {tax.footnote && <p className="invest-valid">{tax.footnote}</p>}
          </div>
        )}
      </div>
    </motion.section>
  );
}

// ---------------------------------------------------------------------------
// Terms
// ---------------------------------------------------------------------------

function Terms({ terms }: { terms: string }) {
  return (
    <motion.section {...reveal} className="pp-sec tight">
      <div className="sec-kicker">
        <span className="eyb">Booking Terms</span>
        <span className="ln" />
      </div>
      <div className="terms-box">
        <p className="terms-body">{terms}</p>
      </div>
    </motion.section>
  );
}

// ---------------------------------------------------------------------------
// Closing
// ---------------------------------------------------------------------------

function Closing({
  agency,
  agencyName,
  logoUrl,
  signatureNote,
  showRegisteredFooter,
}: {
  agency?: ProposalAgency | null;
  agencyName: string;
  logoUrl: string | null;
  signatureNote: string | null;
  showRegisteredFooter: boolean;
}) {
  const contacts: { label: string; value: string }[] = [];
  if (agency?.phone) contacts.push({ label: "Phone", value: agency.phone });
  if (agency?.email) contacts.push({ label: "Email", value: agency.email });
  if (agency?.website) contacts.push({ label: "Web", value: agency.website });

  const registeredLine = [
    agency?.registeredAddress?.trim() || null,
    agency?.gstin ? `GSTIN ${agency.gstin}` : null,
  ]
    .filter(Boolean)
    .join("   ·   ");
  const showRegistered = showRegisteredFooter && registeredLine.length > 0;

  return (
    <footer className="pp-close">
      <div className="glow" />
      <div className="ci">
        <Seal logoUrl={logoUrl} agencyName={agencyName} />
        <p className="close-sig">
          {signatureNote ??
            "When you're ready, we'll handle every detail — so all that's left for you is to arrive."}
        </p>
        <div style={{ marginTop: 26 }}>
          <div className="close-eyb">With warm regards</div>
          <div className="close-agency">{agencyName}</div>
        </div>
        {contacts.length > 0 && (
          <div className="close-contacts">
            {contacts.map((c, i) => (
              <div key={i}>
                <div className="l">{c.label}</div>
                <div className="v">{c.value}</div>
              </div>
            ))}
          </div>
        )}
        {showRegistered && <div className="close-registered">{registeredLine}</div>}
        <div className="close-craft">Crafted with tripOS</div>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function collectInclusions(itinerary: ItineraryContent | null): {
  included: string[];
  excluded: string[];
} {
  if (!itinerary) return { included: [], excluded: [] };
  const dedupe = (lists: (string[] | undefined)[]) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const list of lists) {
      for (const raw of list ?? []) {
        const v = raw.trim();
        if (!v) continue;
        const key = v.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(v);
      }
    }
    return out;
  };
  // Trip-level lists win; each falls back independently to the union of
  // per-day entries when the trip-wide field is empty.
  const tripIncluded = dedupe([itinerary.inclusions]);
  const tripExcluded = dedupe([itinerary.exclusions]);
  return {
    included:
      tripIncluded.length > 0
        ? tripIncluded
        : dedupe(itinerary.days.map((d) => d.inclusions)),
    excluded:
      tripExcluded.length > 0
        ? tripExcluded
        : dedupe(itinerary.days.map((d) => d.exclusions)),
  };
}

function hasAnyMeal(m: {
  breakfast?: boolean;
  lunch?: boolean;
  dinner?: boolean;
}) {
  return !!(m.breakfast || m.lunch || m.dinner);
}

/**
 * True when a foodNote is just a generic restatement of which meals are
 * included — the meal chips already convey it. A genuine recommendation
 * like "Try the duck at Mozaic" survives.
 */
function isGenericMealNote(note: string | null): boolean {
  if (!note) return false;
  const remainder = note
    .toLowerCase()
    .replace(
      /breakfast|lunch|dinner|supper|\bmeal[s]?\s*plan\b|\bmeal[s]?\b|will be (?:provided|served)|included|provided|served|at (?:the )?hotel|\band\b|\bthe\b|\bare\b|\bis\b|\ball\b|\bboth\b/g,
      ""
    )
    .replace(/[\s.,;:()\-+&/]/g, "");
  return remainder.length < 4;
}

function stripDayPrefix(title: string) {
  return title.replace(/^Day\s*\d+\s*[:\-—]\s*/i, "").trim() || title;
}
