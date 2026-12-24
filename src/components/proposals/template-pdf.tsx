/* eslint-disable jsx-a11y/alt-text */
// A4 PDF for the design templates (Journey, Postcard, Noir, Expedition,
// Agenda). Mirrors template-document.tsx within @react-pdf's limits: the
// built-in fonts (Helvetica, Times) have no ₹, ✓ or → glyphs, so money reads
// "Rs." and ticks are drawn as vectors. Artwork comes from template-motifs so
// the PDF matches the web page for the same trip.

import { taxRows } from "@/lib/proposal-taxes";
import {
  Circle,
  Document,
  Font,
  Image,
  Page,
  Path,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import type { ReactNode } from "react";
import type { ProposalPdfSnapshot } from "@/server/services/proposal-pdf";
import { readDay, type ItineraryDay } from "@/lib/ai";
import { TEMPLATES, type DesignTemplateId, type TemplatePalette } from "@/lib/templates";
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
import { OptionsPdf } from "./options-pdf";
import { validUntilOf } from "@/lib/proposal-validity";
import { hasYoungTravellers, partyFor, partyLabel } from "@/lib/travel-party";

// Keep words whole: the default hyphenator breaks short headlines ("hap-pen").
Font.registerHyphenationCallback((word) => [word]);

const TZ = "Asia/Kolkata";
const DAY_MS = 86400000;
const W = 595.28;
const PAD = 44;

/** Keep text inside the built-in fonts' character set. */
function safe(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/₹\s?/g, "Rs. ")
    .replace(/[→➝➔⟶]/g, "-")
    .replace(/[✓✔☑]/g, "")
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, "")
    .trim();
}
function rs(n: number) {
  return "Rs. " + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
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
  return `${fmt(start, { day: "numeric", month: "short" })} - ${fmt(end, { day: "numeric", month: "short", year: "numeric" })}`;
}
function nights(days: number) {
  const n = Math.max(0, days - 1);
  return `${days} days / ${n} night${n === 1 ? "" : "s"}`;
}
function cleanTitle(t: string) {
  return safe(t.replace(/^day\s*\d+\s*[:\-–—]\s*/i, "").trim() || t);
}
function mealsOf(d: ItineraryDay) {
  const m = d.meals ?? {};
  return [m.breakfast && "Breakfast", m.lunch && "Lunch", m.dinner && "Dinner"].filter(Boolean) as string[];
}
// @react-pdf mangles rgba() colours, so translucency is pre-blended into a
// solid hex against the colour it sits on.
function rgb(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function alpha(fg: string, a: number, bg: string) {
  const f = rgb(fg);
  const b = rgb(bg);
  return "#" + f.map((v, i) => Math.round(v * a + b[i] * (1 - a)).toString(16).padStart(2, "0")).join("");
}

type Fonts = { display: string; displayBold: string; body: string; bold: string; hand: string };
const FONTS: Record<DesignTemplateId, Fonts> = {
  journey: { display: "Times-Roman", displayBold: "Times-Bold", body: "Helvetica", bold: "Helvetica-Bold", hand: "Times-Italic" },
  postcard: { display: "Times-Italic", displayBold: "Times-BoldItalic", body: "Helvetica", bold: "Helvetica-Bold", hand: "Times-Italic" },
  noir: { display: "Times-Roman", displayBold: "Times-Roman", body: "Helvetica", bold: "Helvetica-Bold", hand: "Times-Italic" },
  expedition: { display: "Helvetica-Bold", displayBold: "Helvetica-Bold", body: "Helvetica", bold: "Helvetica-Bold", hand: "Times-Italic" },
  agenda: { display: "Helvetica-Bold", displayBold: "Helvetica-Bold", body: "Helvetica", bold: "Helvetica-Bold", hand: "Times-Italic" },
};

/** Accent darkened for small text on the light content pages. */
const ACCENT_INK: Partial<Record<DesignTemplateId, string>> = {
  journey: "#B8692A",
  expedition: "#4D7C0F",
};

type Ctx = {
  t: DesignTemplateId;
  p: TemplatePalette;
  f: Fonts;
  s: ReturnType<typeof makeStyles>;
  snap: ProposalPdfSnapshot;
  days: ItineraryDay[];
  start: Date | null;
  stops: RouteStop[];
  summary: string;
  /** Cover photo as a data: URL (proposal-pdf pre-fetches it), or null. */
  cover: string | null;
};

function makeStyles(p: TemplatePalette, f: Fonts, accentInk: string) {
  return StyleSheet.create({
    cover: { backgroundColor: p.surface, color: p.onSurface, padding: PAD, fontFamily: f.body, fontSize: 10 },
    content: { backgroundColor: p.paper, color: p.ink, paddingTop: 70, paddingBottom: 56, paddingHorizontal: PAD, fontFamily: f.body, fontSize: 10, lineHeight: 1.5 },
    header: { position: "absolute", top: 24, left: PAD, right: PAD, flexDirection: "row", alignItems: "center", borderBottomWidth: 0.5, borderBottomColor: alpha(p.ink, 0.15, p.paper), paddingBottom: 8 },
    headerText: { fontSize: 8, color: p.muted, letterSpacing: 1 },
    footer: { position: "absolute", bottom: 22, left: PAD, right: PAD, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: p.muted },
    eyebrow: { fontFamily: f.bold, fontSize: 8, letterSpacing: 2, textTransform: "uppercase", color: p.accent },
    eyebrowInk: { fontFamily: f.bold, fontSize: 8, letterSpacing: 2, textTransform: "uppercase", color: accentInk },
    secHead: { marginBottom: 14, marginTop: 6 },
    secTitle: { fontFamily: f.display, fontSize: 22, marginTop: 4, color: p.ink },
    meta: { fontFamily: f.bold, fontSize: 7.5, letterSpacing: 1.2, textTransform: "uppercase", color: p.muted },
    dayTitle: { fontFamily: f.display, fontSize: 15, marginTop: 3, marginBottom: 5, color: p.ink },
    text: { fontSize: 9.5, color: alpha(p.ink, 0.86, p.paper), lineHeight: 1.55 },
    chipRow: { flexDirection: "row", flexWrap: "wrap", marginTop: 7 },
    chip: { fontSize: 8, lineHeight: 1.2, paddingVertical: 3.5, paddingHorizontal: 7, borderRadius: 8, borderWidth: 0.6, borderColor: alpha(p.ink, 0.15, p.paper), marginRight: 4, marginBottom: 4, color: p.ink },
    note: { fontSize: 8.5, color: p.muted, marginTop: 3 },
    noteB: { fontFamily: f.bold, color: p.ink },
  });
}

function Mark({ c, onDark, size = 34 }: { c: Ctx; onDark?: boolean; size?: number }) {
  const logo = onDark ? c.snap.agency.logoLight : c.snap.agency.logoDark;
  if (logo) return <Image src={logo} style={{ height: size, maxWidth: size * 3.4, objectFit: "contain" }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 0.8, borderColor: c.p.accent, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: "Times-Roman", fontSize: size * 0.45, color: c.p.accent }}>{c.snap.agency.name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

function Brand({ c, onDark, color }: { c: Ctx; onDark?: boolean; color: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Mark c={c} onDark={onDark} />
      <View style={{ marginLeft: 9 }}>
        <Text style={{ fontFamily: c.f.bold, fontSize: 10, color }}>{safe(c.snap.agency.name)}</Text>
        <Text style={{ fontSize: 7, letterSpacing: 1.2, textTransform: "uppercase", color: alpha(color, 0.7, c.p.surface) }}>{safe(c.snap.branding.tagline) || "Crafted travel"}</Text>
      </View>
    </View>
  );
}

function Tick({ color, bg, size = 10 }: { color: string; bg: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10">
      <Rect x="0" y="0" width="10" height="10" rx="2" fill={bg} />
      <Path d="M2.4 5.2 L4.3 7 L7.8 3.2" stroke={color} strokeWidth={1.4} fill="none" />
    </Svg>
  );
}

function Extras({ c, d }: { c: Ctx; d: ItineraryDay }) {
  const meals = mealsOf(d);
  const food = d.foodNote?.trim();
  return (
    <View>
      {(d.hotel || meals.length > 0) && (
        <View style={c.s.chipRow}>
          {d.hotel ? <Text style={c.s.chip}>Stay: {safe(d.hotel)}{d.roomType ? ` · ${safe(d.roomType)}` : ""}</Text> : null}
          {meals.length > 0 ? <Text style={c.s.chip}>Meals: {meals.join(", ")}</Text> : null}
        </View>
      )}
      {food && !/^(breakfast|lunch|dinner)/i.test(food) ? <Text style={c.s.note}><Text style={c.s.noteB}>Dining. </Text>{safe(food)}</Text> : null}
      {d.transferNote?.trim() ? <Text style={c.s.note}><Text style={c.s.noteB}>Transfer. </Text>{safe(d.transferNote)}</Text> : null}
      {d.notes?.trim() ? <Text style={c.s.note}><Text style={c.s.noteB}>Good to know. </Text>{safe(d.notes)}</Text> : null}
    </View>
  );
}

function SecHead({ c, kicker, title }: { c: Ctx; kicker: string; title: string }) {
  const center = c.t === "noir";
  return (
    <View style={[c.s.secHead, center ? { alignItems: "center" } : {}]} minPresenceAhead={80}>
      <Text style={c.s.eyebrowInk}>{kicker}</Text>
      <Text style={[c.s.secTitle, c.t === "expedition" || c.t === "agenda" ? { textTransform: "uppercase", fontSize: 18 } : {}]}>{title}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ covers

/** Full-bleed photo with a flat tint over it. Opacity, not rgba: rgba renders wrong. */
function PhotoLayer({ src, tint, strength, height }: { src: string; tint: string; strength: number; height?: number }) {
  // Full page: pin all four edges (like the frame lines) so padded pages don't overflow.
  const box = height
    ? { position: "absolute" as const, top: 0, left: 0, width: W, height }
    : { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 };
  return (
    <>
      <Image src={src} style={{ ...box, objectFit: "cover" }} />
      <View style={{ ...box, backgroundColor: tint, opacity: strength }} />
    </>
  );
}

/**
 * A tint that fades in over `height` points, for photo edges. react-pdf
 * ignores stop-opacity in SVG gradients, so this stacks layers that each run
 * to the solid end: every layer edge is a small step, never a seam line.
 * `up` fades towards the top instead (solid at `top`).
 */
export function Fade({ color, top, height, max = 1, up = false }: { color: string; top: number; height: number; max?: number; up?: boolean }) {
  const steps = 28;
  const coverage = (k: number) => max * (k / steps) ** 1.4;
  const layers = [];
  for (let k = 1; k <= steps; k++) {
    // Opacity this layer needs so the stack reaches coverage(k).
    const a = 1 - (1 - coverage(k)) / (1 - coverage(k - 1));
    const start = (height * (k - 1)) / steps;
    layers.push(
      <View
        key={k}
        style={{ position: "absolute", left: 0, width: W, backgroundColor: color, opacity: a, ...(up ? { top, height: height - start } : { top: top + start, height: height - start }) }}
      />
    );
  }
  return <>{layers}</>;
}

function JourneyCover({ c }: { c: Ctx }) {
  const mw = W - PAD * 2, mh = c.cover ? 190 : 250;
  const { points, path } = routeLayout(c.stops.length, mw, mh, hashSeed(c.snap.trip.destination + c.stops.map((s) => s.city).join()));
  const dots: ReactNode[] = [];
  for (let x = 6; x < mw; x += 20) for (let y = 6; y < mh; y += 20) dots.push(<Circle key={`${x}-${y}`} cx={x} cy={y} r={0.8} fill={alpha(c.p.onSurface, 0.18, c.p.surface)} />);
  return (
    <Page size="A4" style={c.s.cover}>
      {c.cover && (
        <>
          <PhotoLayer src={c.cover} tint={c.p.surface} strength={0.3} height={290} />
          <Fade color={c.p.surface} top={0} height={110} max={0.55} up />
          <Fade color={c.p.surface} top={130} height={161} />
        </>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Brand c={c} onDark color={c.p.onSurface} />
        <Text style={{ fontSize: 7.5, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.75 }}>Itinerary · v{c.snap.meta.version}</Text>
      </View>
      <View style={{ marginTop: c.cover ? 118 : 52 }}>
        <Text style={c.s.eyebrow}>{c.snap.trip.travelType} journey</Text>
        <Text style={{ fontFamily: c.f.display, fontSize: 56, marginTop: 8, marginBottom: 10 }}>{safe(c.snap.trip.destination)}</Text>
        <Text style={{ fontSize: 10.5, lineHeight: 1.55, opacity: 0.88, maxWidth: 420 }}>{c.summary}</Text>
        <View style={{ flexDirection: "row", marginTop: 16 }}>
          {[["When", rangeLabel(c.start, c.snap.trip.days)], ["Length", nights(c.snap.trip.days)], ["Travellers", String(c.snap.trip.travelers)]].map(([k, v]) => (
            <View key={k} style={{ marginRight: 26 }}>
              <Text style={{ fontSize: 7, letterSpacing: 1.4, textTransform: "uppercase", opacity: 0.6 }}>{k}</Text>
              <Text style={{ fontSize: 10.5, marginTop: 2 }}>{v}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ marginTop: 30, borderRadius: 14, borderWidth: 0.6, borderColor: alpha(c.p.onSurface, 0.15, c.p.surface), backgroundColor: alpha(c.p.onSurface, 0.04, c.p.surface), position: "relative", height: mh }}>
        <Svg width={mw} height={mh}>
          {dots}
          <Path d={path} stroke={alpha(c.p.accent, 0.25, c.p.surface)} strokeWidth={9} fill="none" strokeLinecap="round" />
          <Path d={path} stroke={c.p.accent} strokeWidth={2.2} fill="none" strokeDasharray="1.5,6" strokeLinecap="round" />
          {points.map((pt, i) => (
            <Circle key={i} cx={pt.x} cy={pt.y} r={8} fill={c.p.accent} />
          ))}
        </Svg>
        {points.map((pt, i) => {
          const above = i % 2 === 0;
          return (
            <View key={i} style={{ position: "absolute", left: pt.x - 60, top: above ? pt.y - 40 : pt.y + 12, width: 120, alignItems: "center" }}>
              {!above && <Text style={{ fontSize: 9.5, fontFamily: c.f.bold }}>{safe(c.stops[i].city)}</Text>}
              <Text style={{ fontSize: 6.5, letterSpacing: 1, textTransform: "uppercase", opacity: 0.6 }}>{c.stops[i].nights} {c.stops[i].nights === 1 ? "night" : "nights"}</Text>
              {above && <Text style={{ fontSize: 9.5, fontFamily: c.f.bold }}>{safe(c.stops[i].city)}</Text>}
            </View>
          );
        })}
        {points.map((pt, i) => (
          <Text key={`n${i}`} style={{ position: "absolute", left: pt.x - 8, top: pt.y - 4.5, width: 16, textAlign: "center", fontSize: 7, fontFamily: c.f.bold, color: c.p.surface }}>{i + 1}</Text>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 18 }}>
        {c.stops.map((s, i) => (
          <Text key={i} style={{ fontSize: 8.5, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 10, backgroundColor: alpha(c.p.onSurface, 0.08, c.p.surface), marginRight: 5, marginBottom: 5 }}>
            <Text style={{ color: c.p.accent, fontFamily: c.f.bold }}>{String(i + 1).padStart(2, "0")} </Text>{safe(s.city)} · {s.nights}N
          </Text>
        ))}
      </View>
      {c.snap.branding.showAtAGlance && c.days.length > 0 && c.days.length <= 14 && (
        <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", borderTopWidth: 0.6, borderTopColor: alpha(c.p.onSurface, 0.15, c.p.surface), paddingTop: 10 }}>
          {c.days.map((d, i) => (
            <View key={i} style={{ width: "50%", flexDirection: "row", paddingVertical: 3, paddingRight: 12 }}>
              <Text style={{ width: 22, fontSize: 8, fontFamily: c.f.bold, color: c.p.accent }}>{String(i + 1).padStart(2, "0")}</Text>
              <Text style={{ flex: 1, fontSize: 8.5, color: alpha(c.p.onSurface, 0.85, c.p.surface) }}>{cleanTitle(d.title)}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={{ position: "absolute", bottom: 30, left: PAD, fontSize: 7.5, opacity: 0.55 }}>Prepared {fmt(new Date(c.snap.meta.preparedAt), { day: "numeric", month: "short", year: "numeric" })} · Valid for {c.snap.meta.validityDays} days</Text>
    </Page>
  );
}

function PostcardCover({ c }: { c: Ctx }) {
  const sw = 92, sh = 112;
  const holes = perforation(sw, sh, 9);
  return (
    <Page size="A4" style={[c.s.cover, { color: c.p.ink }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Brand c={c} color={c.p.ink} />
        <Text style={{ fontSize: 7.5, letterSpacing: 1.5, textTransform: "uppercase", color: c.p.muted }}>Travel proposal · v{c.snap.meta.version}</Text>
      </View>
      <View style={{ marginTop: 34, backgroundColor: "#FFFDF9", borderRadius: 4, padding: 28, borderWidth: 0.5, borderColor: alpha(c.p.ink, 0.12, c.p.paper) }}>
        {c.cover && <Image src={c.cover} style={{ height: 200, objectFit: "cover", borderRadius: 3, marginBottom: 20 }} />}
        <Text style={{ fontFamily: "Times-Italic", fontSize: 22, color: c.p.accent }}>Greetings from</Text>
        <Text style={{ fontFamily: c.f.display, fontSize: 58, marginTop: 4, color: c.p.ink }}>{safe(c.snap.trip.destination)}</Text>
        <Text style={{ fontSize: 7.5, letterSpacing: 1.4, textTransform: "uppercase", color: c.p.muted, marginTop: 6 }}>
          {rangeLabel(c.start, c.snap.trip.days)} · {nights(c.snap.trip.days)} · {c.snap.trip.travelers} travellers
        </Text>
        <Text style={{ fontSize: 10.5, lineHeight: 1.6, marginTop: 14, color: alpha(c.p.ink, 0.85, c.p.paper) }}>{c.summary}</Text>
        <View style={{ borderTopWidth: 0.8, borderTopColor: alpha(c.p.ink, 0.2, c.p.paper), borderStyle: "dashed", marginTop: 22, paddingTop: 20, flexDirection: "row" }}>
          <View style={{ flex: 1, paddingRight: 18 }}>
            {[`Dear traveller,`, `Here is the ${c.snap.trip.travelType.toLowerCase()} we planned for you. Every day is inside. Tell us what to change.`, `- ${safe(c.snap.agency.name)}`].map((line, i) => (
              <Text key={i} style={{ fontFamily: "Times-Italic", fontSize: 14, color: "#2B3F63", lineHeight: 1.7, borderBottomWidth: 0.5, borderBottomColor: alpha(c.p.ink, 0.15, c.p.paper), textAlign: i === 2 ? "right" : "left", marginBottom: 4 }}>{line}</Text>
            ))}
          </View>
          <View style={{ width: 170, alignItems: "flex-end" }}>
            <View style={{ position: "relative", width: sw + 8, height: sh + 8 }}>
              <Svg width={sw + 8} height={sh + 8} viewBox={`-4 -4 ${sw + 8} ${sh + 8}`}>
                <Rect x="0" y="0" width={sw} height={sh} fill="#FFFDF9" />
                {holes.map((h, i) => <Circle key={i} cx={h.x} cy={h.y} r={3} fill={c.p.surface} />)}
                <Rect x="7" y="7" width={sw - 14} height={sh - 14} fill={c.p.accent} />
              </Svg>
              {c.cover && (
                <>
                  <Image src={c.cover} style={{ position: "absolute", top: 11, left: 11, width: sw - 14, height: sh - 14, objectFit: "cover" }} />
                  <View style={{ position: "absolute", top: 11, left: 11, width: sw - 14, height: sh - 14, backgroundColor: "#000000", opacity: 0.3 }} />
                </>
              )}
              <Text style={{ position: "absolute", top: 18, left: 0, width: sw + 8, textAlign: "center", fontSize: 6, letterSpacing: 1.4, color: "#FFFDF9", fontFamily: c.f.bold }}>{c.snap.trip.travelType.toUpperCase().slice(0, 14)}</Text>
              <Text style={{ position: "absolute", top: 38, left: 0, width: sw + 8, textAlign: "center", fontSize: 34, color: "#FFFDF9", fontFamily: "Times-Roman" }}>{placeInitials(c.snap.trip.destination)}</Text>
              <Text style={{ position: "absolute", top: 90, left: 0, width: sw + 8, textAlign: "center", fontSize: 6, letterSpacing: 1.4, color: "#FFFDF9", fontFamily: c.f.bold }}>{c.snap.trip.days} DAYS</Text>
            </View>
            <View style={{ marginTop: -26, marginRight: 50 }}>
              <Svg width={150} height={70} viewBox="0 0 230 120">
                <Circle cx={58} cy={60} r={48} stroke="#2F5D7C" strokeWidth={2} fill="none" />
                <Circle cx={58} cy={60} r={40} stroke="#2F5D7C" strokeWidth={1} fill="none" />
                {postmarkWaves(112, 5, 9, 3).map((d, i) => <Path key={i} d={d} stroke="#2F5D7C" strokeWidth={1.6} fill="none" transform="translate(112 38)" />)}
              </Svg>
            </View>
          </View>
        </View>
      </View>
    </Page>
  );
}

function cornerPaths(pos: "tl" | "tr" | "bl" | "br", size = 46) {
  const mx = pos === "tr" || pos === "br";
  const my = pos === "bl" || pos === "br";
  const X = (x: number) => (mx ? size - x : x);
  const Y = (y: number) => (my ? size - y : y);
  const sweep = mx !== my ? 1 : 0;
  return [10, 18, 26, 34].map((r) => `M${X(0)} ${Y(r)} A${r} ${r} 0 0 ${sweep} ${X(r)} ${Y(0)}`).concat(`M${X(0)} ${Y(0)} L${X(16)} ${Y(16)}`);
}

function NoirCover({ c }: { c: Ctx }) {
  const corner = (pos: "tl" | "tr" | "bl" | "br") => {
    return (
      <View key={pos} style={{ position: "absolute", width: 46, height: 46, ...(pos.includes("t") ? { top: 22 } : { bottom: 22 }), ...(pos.includes("l") ? { left: 22 } : { right: 22 }) }}>
        <Svg width={46} height={46}>
          {cornerPaths(pos).map((d, i) => <Path key={i} d={d} stroke={c.p.accent} strokeWidth={0.8} fill="none" />)}
        </Svg>
      </View>
    );
  };
  return (
    <Page size="A4" style={[c.s.cover, { alignItems: "center", justifyContent: "space-between", paddingVertical: 70, textAlign: "center" }]}>
      {c.cover && <PhotoLayer src={c.cover} tint={c.p.surface} strength={0.64} />}
      <View style={{ position: "absolute", top: 22, left: 22, right: 22, bottom: 22, borderWidth: 0.7, borderColor: c.p.accent }} />
      <View style={{ position: "absolute", top: 27, left: 27, right: 27, bottom: 27, borderWidth: 0.4, borderColor: alpha(c.p.accent, 0.6, c.p.surface) }} />
      {(["tl", "tr", "bl", "br"] as const).map(corner)}
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Mark c={c} onDark size={30} />
        <Text style={{ marginLeft: 10, fontSize: 8, letterSpacing: 3, textTransform: "uppercase", color: c.p.accent }}>{safe(c.snap.agency.name)}</Text>
      </View>
      <View style={{ alignItems: "center", paddingHorizontal: 30 }}>
        <Text style={[c.s.eyebrow, { letterSpacing: 3 }]}>A private journey</Text>
        <Text style={{ fontFamily: "Times-Roman", fontSize: 50, letterSpacing: 7, textTransform: "uppercase", marginTop: 16, marginBottom: 16, textAlign: "center" }}>{safe(c.snap.trip.destination)}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 18 }}>
          <View style={{ width: 5, height: 5, borderWidth: 0.7, borderColor: c.p.accent, transform: "rotate(45deg)" }} />
          <View style={{ width: 90, height: 0.7, backgroundColor: c.p.accent, marginHorizontal: 7 }} />
          <View style={{ width: 5, height: 5, borderWidth: 0.7, borderColor: c.p.accent, transform: "rotate(45deg)" }} />
        </View>
        <Text style={{ fontFamily: "Times-Italic", fontSize: 13, lineHeight: 1.6, opacity: 0.85, maxWidth: 380, textAlign: "center" }}>{c.summary}</Text>
      </View>
      <View style={{ flexDirection: "row" }}>
        {[["Dates", rangeLabel(c.start, c.snap.trip.days)], ["Duration", nights(c.snap.trip.days)], ["Guests", String(c.snap.trip.travelers)]].map(([k, v], i) => (
          <View key={k} style={{ paddingHorizontal: 20, borderLeftWidth: i ? 0.6 : 0, borderLeftColor: alpha(c.p.accent, 0.5, c.p.surface), alignItems: "center" }}>
            <Text style={{ fontSize: 6.5, letterSpacing: 2.4, textTransform: "uppercase", color: c.p.accent }}>{k}</Text>
            <Text style={{ fontSize: 10, marginTop: 3 }}>{v}</Text>
          </View>
        ))}
      </View>
    </Page>
  );
}

function ExpeditionCover({ c }: { c: Ctx }) {
  const paths = contourPaths(hashSeed(c.snap.trip.destination), 595, 842, 9);
  const exp = c.days.reduce((n, d) => n + (d.activities?.length ?? 0), 0);
  return (
    <Page size="A4" style={[c.s.cover, { padding: 0 }]}>
      {c.cover && <PhotoLayer src={c.cover} tint={c.p.surface} strength={0.74} />}
      <View style={{ position: "absolute", top: 0, left: 0 }}>
        <Svg width={595} height={841}>
          {paths.map((d, i) => <Path key={i} d={d} stroke={c.p.accent} strokeWidth={0.8} strokeOpacity={0.22} fill="none" />)}
        </Svg>
      </View>
      <View style={{ flex: 1, padding: PAD, justifyContent: "space-between" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Brand c={c} onDark color={c.p.onSurface} />
        <Text style={{ fontSize: 7.5, letterSpacing: 1.4, textTransform: "uppercase", color: c.p.accent, borderWidth: 0.7, borderColor: c.p.accent, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 }}>Expedition brief · v{c.snap.meta.version}</Text>
      </View>
      <View>
        <Text style={c.s.eyebrow}>{safe(c.snap.trip.travelType)} · {rangeLabel(c.start, c.snap.trip.days)}</Text>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 76, textTransform: "uppercase", letterSpacing: -2, lineHeight: 0.95, marginTop: 10, marginBottom: 14 }}>{safe(c.snap.trip.destination)}</Text>
        <Text style={{ fontSize: 10.5, lineHeight: 1.55, opacity: 0.88, maxWidth: 420 }}>{c.summary}</Text>
      </View>
      <View style={{ flexDirection: "row", borderWidth: 0.7, borderColor: alpha(c.p.accent, 0.4, c.p.surface), borderRadius: 10 }}>
        {[["Days", c.snap.trip.days], ["Stops", c.stops.length], ["Travellers", c.snap.trip.travelers], ["Experiences", exp]].map(([k, v], i) => (
          <View key={String(k)} style={{ flex: 1, padding: 12, borderLeftWidth: i ? 0.7 : 0, borderLeftColor: alpha(c.p.accent, 0.4, c.p.surface) }}>
            <Text style={{ fontSize: 6.5, letterSpacing: 1.6, textTransform: "uppercase", opacity: 0.7 }}>{k}</Text>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 26, color: c.p.accent, marginTop: 2 }}>{String(v).padStart(2, "0")}</Text>
          </View>
        ))}
      </View>
      </View>
    </Page>
  );
}

function AgendaCover({ c }: { c: Ctx }) {
  return (
    <Page size="A4" style={[c.s.cover, { backgroundColor: c.p.paper, color: c.p.ink, padding: 0 }]}>
      <View style={{ backgroundColor: c.p.surface, paddingVertical: 14, paddingHorizontal: PAD, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Brand c={c} onDark color={c.p.onSurface} />
        <Text style={{ fontSize: 7.5, letterSpacing: 1.4, textTransform: "uppercase", color: alpha(c.p.onSurface, 0.75, c.p.surface) }}>Travel programme · Ref v{c.snap.meta.version}</Text>
      </View>
      <View style={{ paddingHorizontal: PAD, paddingTop: 40 }}>
        <Text style={c.s.eyebrow}>{safe(c.snap.trip.travelType)} programme</Text>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 40, letterSpacing: -1, color: c.p.surface, marginTop: 8, marginBottom: 10 }}>{safe(c.snap.trip.destination)}</Text>
        <Text style={{ fontSize: 10, lineHeight: 1.55, color: c.p.muted, maxWidth: 440 }}>{c.summary}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 20, borderWidth: 0.6, borderColor: alpha(c.p.ink, 0.12, c.p.paper), borderRadius: 6 }}>
          {[["Dates", rangeLabel(c.start, c.snap.trip.days)], ["Duration", nights(c.snap.trip.days)], ["Travellers", String(c.snap.trip.travelers)], ["Prepared", fmt(new Date(c.snap.meta.preparedAt), { day: "numeric", month: "short", year: "numeric" })]].map(([k, v], i) => (
            <View key={k} style={{ width: "25%", padding: 9, borderLeftWidth: i ? 0.6 : 0, borderLeftColor: alpha(c.p.ink, 0.12, c.p.paper) }}>
              <Text style={{ fontSize: 6.5, letterSpacing: 1.2, textTransform: "uppercase", color: c.p.muted }}>{k}</Text>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9.5, marginTop: 2 }}>{v}</Text>
            </View>
          ))}
        </View>
        {c.cover && c.days.length <= 10 && (
          <Image src={c.cover} style={{ marginTop: 20, height: 150, objectFit: "cover", borderRadius: 6 }} />
        )}
        {c.snap.branding.showAtAGlance && c.days.length > 0 && (
          <View style={{ marginTop: 24, borderRadius: 6, borderWidth: 0.6, borderColor: alpha(c.p.ink, 0.12, c.p.paper) }}>
            <View style={{ flexDirection: "row", backgroundColor: c.p.surface, paddingVertical: 6, paddingHorizontal: 8 }}>
              {["Day", "Date", "Location", "Highlights", "Stay"].map((h, i) => (
                <Text key={h} style={{ fontSize: 6.5, letterSpacing: 1.1, textTransform: "uppercase", color: c.p.onSurface, fontFamily: c.f.bold, width: ["8%", "12%", "18%", "37%", "25%"][i] }}>{h}</Text>
              ))}
            </View>
            {c.days.map((d, i) => {
              const date = dayDate(c.start, i);
              return (
                <View key={i} wrap={false} style={{ flexDirection: "row", paddingVertical: 6, paddingHorizontal: 8, borderTopWidth: 0.5, borderTopColor: alpha(c.p.ink, 0.1, c.p.paper), backgroundColor: i % 2 ? alpha(c.p.accent, 0.04, "#FFFFFF") : "#FFFFFF" }}>
                  <Text style={{ width: "8%", fontSize: 8.5, fontFamily: c.f.bold, color: c.p.accent }}>{String(i + 1).padStart(2, "0")}</Text>
                  <Text style={{ width: "12%", fontSize: 8.5 }}>{date ? fmt(date, { day: "numeric", month: "short" }) : "-"}</Text>
                  <Text style={{ width: "18%", fontSize: 8.5 }}>{safe(d.city) || "-"}</Text>
                  <Text style={{ width: "37%", fontSize: 8.5, paddingRight: 6 }}>{safe((d.activities ?? []).slice(0, 2).join(", ")) || cleanTitle(d.title)}</Text>
                  <Text style={{ width: "25%", fontSize: 8.5 }}>{safe(d.hotel) || "-"}</Text>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </Page>
  );
}

// ------------------------------------------------------------------ days

function JourneyDays({ c }: { c: Ctx }) {
  return (
    <View>
      <SecHead c={c} kicker="Day by day" title="Your route, one day at a time" />
      {c.days.map((d, i) => {
        const date = dayDate(c.start, i);
        const moved = i > 0 && d.city && c.days[i - 1].city !== d.city;
        return (
          <View key={i} wrap={false} style={{ flexDirection: "row", marginBottom: 10 }}>
            <View style={{ width: 34, alignItems: "center" }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.p.surface, alignItems: "center", justifyContent: "center", marginTop: moved ? 16 : 6 }}>
                <Text style={{ color: c.p.accent, fontFamily: c.f.bold, fontSize: 8.5 }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, width: 0, borderLeftWidth: 1, borderLeftColor: c.p.accent, borderStyle: "dashed", marginTop: 3 }} />
            </View>
            <View style={{ flex: 1 }}>
              {moved ? <Text style={[c.s.eyebrowInk, { marginBottom: 4 }]}>On to {safe(d.city)}</Text> : null}
              <View style={{ backgroundColor: c.p.card, borderRadius: 8, borderWidth: 0.6, borderColor: alpha(c.p.ink, 0.1, c.p.paper), padding: 12 }}>
                <Text style={c.s.meta}>Day {String(i + 1).padStart(2, "0")}{date ? ` · ${fmt(date, { weekday: "short", day: "numeric", month: "short" })}` : ""}{d.city ? ` · ${safe(d.city)}` : ""}</Text>
                <Text style={c.s.dayTitle}>{cleanTitle(d.title)}</Text>
                {d.summary ? <Text style={c.s.text}>{safe(d.summary)}</Text> : null}
                {(d.activities?.length ?? 0) > 0 && (
                  <View style={c.s.chipRow}>{d.activities!.map((a, k) => <Text key={k} style={[c.s.chip, { backgroundColor: alpha(c.p.surface, 0.05, c.p.card) }]}>{safe(a)}</Text>)}</View>
                )}
                <Extras c={c} d={d} />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function PostcardDays({ c }: { c: Ctx }) {
  return (
    <View>
      <SecHead c={c} kicker="Day by day" title="A postcard for every day" />
      {c.days.map((d, i) => {
        const date = dayDate(c.start, i);
        return (
          <View key={i} wrap={false} style={{ backgroundColor: c.p.card, borderRadius: 4, borderWidth: 0.6, borderColor: alpha(c.p.ink, 0.12, c.p.paper), padding: 14, marginBottom: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 0.6, borderBottomColor: alpha(c.p.ink, 0.18, c.p.paper), borderStyle: "dashed", paddingBottom: 7, marginBottom: 5 }}>
              <Text style={{ backgroundColor: c.p.accent, color: "#FFFDF9", fontFamily: c.f.bold, fontSize: 7, letterSpacing: 1.4, textTransform: "uppercase", paddingVertical: 3, paddingHorizontal: 6, borderRadius: 2 }}>Day {i + 1}</Text>
              <Text style={{ fontFamily: "Times-Italic", fontSize: 15, color: "#2B3F63", marginLeft: 8 }}>{safe(d.city) || safe(c.snap.trip.destination)}</Text>
              <View style={{ flex: 1 }} />
              {date ? <Text style={{ fontSize: 7, letterSpacing: 1.2, textTransform: "uppercase", color: "#2F5D7C", borderWidth: 0.8, borderColor: "#2F5D7C", borderRadius: 8, paddingVertical: 2, paddingHorizontal: 7 }}>{fmt(date, { weekday: "short", day: "numeric", month: "short" })}</Text> : null}
            </View>
            <Text style={c.s.dayTitle}>{cleanTitle(d.title)}</Text>
            {d.summary ? <Text style={c.s.text}>{safe(d.summary)}</Text> : null}
            {(d.activities?.length ?? 0) > 0 && (
              <View style={{ marginTop: 6 }}>
                {d.activities!.map((a, k) => (
                  <View key={k} style={{ flexDirection: "row", alignItems: "center", marginTop: 2.5 }}>
                    <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.p.accent, marginRight: 7 }} />
                    <Text style={{ fontSize: 9.5 }}>{safe(a)}</Text>
                  </View>
                ))}
              </View>
            )}
            <Extras c={c} d={d} />
          </View>
        );
      })}
    </View>
  );
}

function NoirDays({ c }: { c: Ctx }) {
  return (
    <View>
      <SecHead c={c} kicker="The itinerary" title="Day by day" />
      {c.days.map((d, i) => {
        const date = dayDate(c.start, i);
        return (
          <View key={i} wrap={false} style={{ flexDirection: "row", borderTopWidth: 0.6, borderTopColor: alpha(c.p.accent, 0.3, c.p.paper), paddingVertical: 16 }}>
            <Text style={{ width: 92, fontFamily: "Times-Roman", fontSize: 56, color: alpha(c.p.accent, 0.85, c.p.paper), lineHeight: 0.9 }}>{String(i + 1).padStart(2, "0")}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[c.s.meta, { color: c.p.accent, letterSpacing: 2 }]}>{[safe(d.city), date && fmt(date, { weekday: "long", day: "numeric", month: "long" })].filter(Boolean).join(" · ") || `Day ${i + 1}`}</Text>
              <Text style={[c.s.dayTitle, { fontSize: 18 }]}>{cleanTitle(d.title)}</Text>
              {d.summary ? <Text style={c.s.text}>{safe(d.summary)}</Text> : null}
              {(d.activities?.length ?? 0) > 0 && (
                <View style={{ marginTop: 6 }}>
                  {d.activities!.map((a, k) => (
                    <View key={k} style={{ flexDirection: "row", alignItems: "center", marginTop: 3 }}>
                      <View style={{ width: 10, height: 0.7, backgroundColor: c.p.accent, marginRight: 8 }} />
                      <Text style={{ fontSize: 9.5 }}>{safe(a)}</Text>
                    </View>
                  ))}
                </View>
              )}
              <Extras c={c} d={d} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function ExpeditionDays({ c }: { c: Ctx }) {
  return (
    <View>
      <SecHead c={c} kicker="The route" title="Stage by stage" />
      {c.days.map((d, i) => {
        const date = dayDate(c.start, i);
        return (
          <View key={i} wrap={false} style={{ flexDirection: "row", borderRadius: 8, borderWidth: 0.6, borderColor: alpha(c.p.ink, 0.12, c.p.paper), marginBottom: 9, backgroundColor: c.p.card }}>
            <View style={{ width: 118, backgroundColor: c.p.surface, padding: 11, borderTopLeftRadius: 8, borderBottomLeftRadius: 8 }}>
              <Text style={{ fontFamily: "Helvetica-Bold", color: c.p.accent, fontSize: 9, letterSpacing: 0.8, textTransform: "uppercase" }}>Stage {String(i + 1).padStart(2, "0")}</Text>
              <Text style={{ fontFamily: "Helvetica-Bold", color: c.p.onSurface, fontSize: 13, marginTop: 3 }}>{safe(d.city) || safe(c.snap.trip.destination)}</Text>
              {date ? <Text style={{ color: alpha(c.p.onSurface, 0.7, c.p.surface), fontSize: 7.5, marginTop: 2 }}>{fmt(date, { weekday: "short", day: "numeric", month: "short" })}</Text> : null}
              {(d.activities?.length ?? 0) > 0 ? <Text style={{ color: alpha(c.p.onSurface, 0.7, c.p.surface), fontSize: 7.5, marginTop: 2 }}>{d.activities!.length} experiences</Text> : null}
            </View>
            <View style={{ flex: 1, padding: 12 }}>
              <Text style={[c.s.dayTitle, { fontFamily: "Helvetica-Bold", fontSize: 13 }]}>{cleanTitle(d.title)}</Text>
              {d.summary ? <Text style={c.s.text}>{safe(d.summary)}</Text> : null}
              {(d.activities?.length ?? 0) > 0 && (
                <View style={{ marginTop: 6 }}>
                  {d.activities!.map((a, k) => (
                    <View key={k} style={{ flexDirection: "row", alignItems: "center", marginTop: 3 }}>
                      <Tick color={c.p.surface} bg={c.p.accent} />
                      <Text style={{ fontSize: 9.5, marginLeft: 6 }}>{safe(a)}</Text>
                    </View>
                  ))}
                </View>
              )}
              <Extras c={c} d={d} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function AgendaDays({ c }: { c: Ctx }) {
  return (
    <View>
      <SecHead c={c} kicker="Schedule" title="Daily programme" />
      {c.days.map((d, i) => {
        const date = dayDate(c.start, i);
        const rows: [string, ReactNode][] = [];
        if (d.summary) rows.push(["Overview", <Text key="o" style={c.s.text}>{safe(d.summary)}</Text>]);
        if (d.activities?.length) rows.push(["Programme", <View key="p">{d.activities.map((a, k) => <Text key={k} style={c.s.text}><Text style={{ color: c.p.accent, fontFamily: c.f.bold }}>{k + 1}. </Text>{safe(a)}</Text>)}</View>]);
        if (d.hotel) rows.push(["Accommodation", <Text key="h" style={c.s.text}>{safe(d.hotel)}{d.roomType ? ` · ${safe(d.roomType)}` : ""}</Text>]);
        if (mealsOf(d).length) rows.push(["Meals", <Text key="m" style={c.s.text}>{mealsOf(d).join(", ")}</Text>]);
        if (d.transferNote?.trim()) rows.push(["Transfer", <Text key="t" style={c.s.text}>{safe(d.transferNote)}</Text>]);
        if (d.notes?.trim()) rows.push(["Notes", <Text key="n" style={c.s.text}>{safe(d.notes)}</Text>]);
        return (
          <View key={i} wrap={false} style={{ borderWidth: 0.6, borderColor: alpha(c.p.ink, 0.12, c.p.paper), borderRadius: 6, marginBottom: 9, backgroundColor: c.p.card }}>
            <View style={{ flexDirection: "row", backgroundColor: alpha(c.p.accent, 0.1, c.p.paper), paddingVertical: 6, paddingHorizontal: 10, borderTopLeftRadius: 6, borderTopRightRadius: 6 }}>
              <Text style={{ fontFamily: c.f.bold, fontSize: 8.5, color: c.p.accent, marginRight: 12 }}>Day {String(i + 1).padStart(2, "0")}</Text>
              <Text style={{ fontFamily: c.f.bold, fontSize: 8.5, color: c.p.surface }}>{date ? fmt(date, { weekday: "long", day: "numeric", month: "long" }) : ""}</Text>
              <View style={{ flex: 1 }} />
              <Text style={{ fontFamily: c.f.bold, fontSize: 8.5, color: c.p.surface }}>{safe(d.city)}</Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 6 }}>
              <Text style={[c.s.dayTitle, { fontFamily: "Helvetica-Bold", fontSize: 12.5 }]}>{cleanTitle(d.title)}</Text>
              {rows.map(([k, v], r) => (
                <View key={k} style={{ flexDirection: "row", paddingVertical: 5, borderTopWidth: r ? 0.5 : 0, borderTopColor: alpha(c.p.ink, 0.1, c.p.paper) }}>
                  <Text style={{ width: 92, fontSize: 7, letterSpacing: 1, textTransform: "uppercase", color: c.p.muted, fontFamily: c.f.bold, paddingTop: 2 }}>{k}</Text>
                  <View style={{ flex: 1 }}>{v}</View>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------------ shared

function Legs({ c }: { c: Ctx }) {
  return (
    <View style={{ marginBottom: 18 }}>
      <SecHead c={c} kicker="Getting there" title="Flights and trains" />
      {c.snap.segments.map((s) => {
        const id = s.type === "FLIGHT" ? [s.airline, s.flightNumber].filter(Boolean).join(" · ") : [s.trainName, s.trainNumber].filter(Boolean).join(" · ");
        const stops = formatStopSummary(s.stops, s.type, s.flightNumber);
        const dur = formatJourneyDuration(s.departureTime, s.arrivalTime);
        return (
          <View key={s.id} wrap={false} style={{ borderWidth: 0.6, borderColor: alpha(c.p.ink, 0.12, c.p.paper), borderRadius: 6, padding: 9, marginBottom: 6, backgroundColor: c.p.card }}>
            <Text style={c.s.eyebrowInk}>{s.type === "FLIGHT" ? "Flight" : "Train"}</Text>
            <Text style={{ fontFamily: c.f.display, fontSize: 12.5, marginTop: 2 }}>{safe(s.from)} to {safe(s.to)}</Text>
            <Text style={c.s.note}>
              {formatSegmentDate(s.departureTime)} · {formatSegmentTime(s.departureTime)} - {formatSegmentTime(s.arrivalTime)}{dur ? ` · ${dur}` : ""}{stops ? ` · ${stops}` : ""}{id ? ` · ${safe(id)}` : ""}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function collect(c: Ctx) {
  const it = c.snap.itinerary;
  const inc = new Set<string>();
  const exc = new Set<string>();
  (it?.inclusions ?? []).forEach((x) => x.trim() && inc.add(x.trim()));
  (it?.exclusions ?? []).forEach((x) => x.trim() && exc.add(x.trim()));
  if (!inc.size) c.days.forEach((d) => (d.inclusions ?? []).forEach((x) => x.trim() && inc.add(x.trim())));
  if (!exc.size) c.days.forEach((d) => (d.exclusions ?? []).forEach((x) => x.trim() && exc.add(x.trim())));
  return { included: [...inc], excluded: [...exc] };
}

function Inclusions({ c }: { c: Ctx }) {
  const { included, excluded } = collect(c);
  if (!c.snap.branding.showInclusions || (!included.length && !excluded.length)) return null;
  const col = (title: string, items: string[], yes: boolean) => (
    <View style={{ flex: 1, paddingRight: 12 }}>
      <Text style={{ fontFamily: c.f.bold, fontSize: 9.5, marginBottom: 5 }}>{title}</Text>
      {items.map((x, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", marginTop: 3 }}>
          {yes ? <Tick color={c.p.surface} bg={c.p.accent} size={8} /> : <Text style={{ fontSize: 9, color: c.p.muted, width: 8 }}>×</Text>}
          <Text style={{ fontSize: 9.5, marginLeft: 6, flex: 1 }}>{safe(x)}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View wrap={false} style={{ marginTop: 14 }}>
      <SecHead c={c} kicker="The fine print" title="What's included" />
      <View style={{ flexDirection: "row" }}>
        {included.length > 0 && col("Included", included, true)}
        {excluded.length > 0 && col("Not included", excluded, false)}
      </View>
    </View>
  );
}

function Investment({ c }: { c: Ctx }) {
  const p = c.snap.pricing;
  if (!p) return null;
  const tax = taxRows(p.taxes, rs);
  const valid = validUntilOf(c.snap.meta) ?? new Date(c.snap.meta.preparedAt);
  const party = partyFor(c.snap.itinerary, p.travelers);
  const dark = c.t === "postcard" ? "#3A2A22" : c.t === "noir" ? "#08080A" : c.p.surface;
  const onDark = c.t === "postcard" ? "#FFF6EC" : c.p.onSurface;
  return (
    <View wrap={false} style={{ marginTop: 18, backgroundColor: dark, borderRadius: 10, padding: 20, borderWidth: c.t === "noir" ? 0.6 : 0, borderColor: alpha(c.p.accent, 0.4, dark) }}>
      <Text style={c.s.eyebrow}>Your investment</Text>
      <View style={{ flexDirection: "row", marginTop: 8, alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 8.5, color: alpha(onDark, 0.75, dark) }}>Total for {party ? partyLabel(party) : `${p.travelers} ${p.travelers === 1 ? "traveller" : "travellers"}`}</Text>
          <Text style={{ fontFamily: c.f.display, fontSize: 30, lineHeight: 1.2, color: c.p.accent, marginTop: 4 }}>{rs(p.total)}</Text>
          {/* Children's prices differ: a per-person figure would mislead. */}
          {hasYoungTravellers(party) ? null : <Text style={{ fontSize: 9.5, lineHeight: 1.3, color: onDark, marginTop: 4 }}>{rs(p.perPerson)} per person</Text>}
          {tax.short ? <Text style={{ fontSize: 8.5, lineHeight: 1.3, color: alpha(onDark, 0.85, dark), marginTop: 3 }}>{tax.short}</Text> : null}
          <Text style={{ fontSize: 7.5, color: alpha(onDark, 0.6, dark), marginTop: 8 }}>Price valid until {fmt(valid, { day: "numeric", month: "short", year: "numeric" })}</Text>
        </View>
        <View style={{ flex: 1.1 }}>
          {p.categories.map((l) => (
            <View key={l.category} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: alpha(onDark, 0.18, dark) }}>
              <Text style={{ fontSize: 9, color: onDark }}>{l.label}</Text>
              <Text style={{ fontSize: 9, color: onDark }}>{rs(l.amount)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 6, paddingBottom: tax.rows.length ? 5 : 0, borderBottomWidth: tax.rows.length ? 0.5 : 0, borderBottomColor: alpha(onDark, 0.18, dark) }}>
            <Text style={{ fontSize: 9.5, color: onDark, fontFamily: c.f.bold }}>{tax.rows.length ? "Package total" : "Total"}</Text>
            <Text style={{ fontSize: 9.5, color: onDark, fontFamily: c.f.bold }}>{rs(p.total)}</Text>
          </View>
          {tax.rows.map((r) => (
            <View key={r.key} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: r.strong ? 6 : 5, borderBottomWidth: r.strong ? 0 : 0.5, borderBottomColor: alpha(onDark, 0.18, dark) }}>
              <Text style={{ fontSize: r.strong ? 9.5 : 9, color: onDark, fontFamily: r.strong ? c.f.bold : undefined }}>{r.label}</Text>
              <Text style={{ fontSize: r.strong ? 9.5 : 9, color: onDark, fontFamily: r.strong ? c.f.bold : undefined }}>{r.amount == null ? "On your invoice" : rs(r.amount)}</Text>
            </View>
          ))}
        </View>
      </View>
      {tax.footnote ? <Text style={{ fontSize: 7.5, lineHeight: 1.4, color: alpha(onDark, 0.65, dark), marginTop: 10 }}>{tax.footnote}</Text> : null}
    </View>
  );
}

function Terms({ c }: { c: Ctx }) {
  const terms = c.snap.agency.terms?.trim();
  if (!c.snap.branding.showTerms || !terms) return null;
  return (
    <View style={{ marginTop: 18 }} wrap={terms.length > 1200}>
      <SecHead c={c} kicker="Terms" title="Booking terms" />
      <Text style={[c.s.note, { fontSize: 8.5, lineHeight: 1.55 }, c.t === "noir" ? { textAlign: "center" } : {}]}>{safe(terms)}</Text>
    </View>
  );
}

function Closing({ c }: { c: Ctx }) {
  const dark = c.t === "postcard" ? "#3A2A22" : c.t === "noir" ? "#08080A" : c.p.surface;
  const onDark = c.t === "postcard" ? "#FFF6EC" : c.p.onSurface;
  const a = c.snap.agency;
  const contacts = [a.phone, a.email, a.website].filter(Boolean) as string[];
  return (
    <Page size="A4" style={{ backgroundColor: dark, color: onDark, padding: 60, alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: c.f.body }}>
      <Mark c={c} onDark size={46} />
      <Text style={{ fontFamily: c.f.display, fontSize: 24, marginTop: 18, maxWidth: 360, textAlign: "center", lineHeight: 1.3 }}>
        {safe(c.snap.branding.signatureNote) || "We would love to make this trip happen for you."}
      </Text>
      <Text style={{ fontFamily: c.f.bold, fontSize: 11, marginTop: 14, letterSpacing: 0.6 }}>{safe(a.name)}</Text>
      {c.snap.branding.showContactStrip && contacts.length > 0 && (
        <Text style={{ fontSize: 9.5, marginTop: 8, color: c.p.accent }}>{contacts.map(safe).join("   ·   ")}</Text>
      )}
      {c.snap.branding.showRegisteredFooter && (a.gstin || a.registeredAddress) ? (
        <Text style={{ position: "absolute", bottom: 40, left: 60, right: 60, fontSize: 7, textAlign: "center", color: alpha(onDark, 0.55, dark) }}>
          {[safe(a.registeredAddress), a.gstin ? `GSTIN ${a.gstin}` : ""].filter(Boolean).join(" · ")}
        </Text>
      ) : null}
    </Page>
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

export function TemplatePdfDocument({ snapshot, template }: { snapshot: ProposalPdfSnapshot; template: DesignTemplateId }) {
  const p = TEMPLATES[template].palette;
  const f = FONTS[template];
  const days = (snapshot.itinerary?.days ?? []).map((d) => readDay(d));
  const c: Ctx = {
    t: template,
    p,
    f,
    s: makeStyles(p, f, ACCENT_INK[template] ?? p.accent),
    snap: snapshot,
    days,
    start: snapshot.trip.startDate ? new Date(snapshot.trip.startDate) : null,
    stops: routeStops(days, snapshot.trip.destination),
    summary: safe(snapshot.itinerary?.summary) || `A ${snapshot.trip.days}-day ${snapshot.trip.travelType.toLowerCase()} journey through ${safe(snapshot.trip.destination)}, planned day by day.`,
    cover: snapshot.branding.coverStyle === "photo" ? snapshot.itinerary?.coverImageUrl || null : null,
  };
  const Cover = COVERS[template];
  const Days = DAYS[template];
  return (
    <Document
      title={`${safe(snapshot.agency.name)} - ${safe(snapshot.trip.destination)}`}
      author={safe(snapshot.agency.name)}
      subject={`${TEMPLATES[template].name} design travel proposal`}
    >
      <Cover c={c} />
      <Page size="A4" style={c.s.content}>
        <View style={c.s.header} fixed>
          <Text style={[c.s.headerText, { fontFamily: f.bold, color: p.ink }]}>{safe(snapshot.agency.name)}</Text>
          <Text style={[c.s.headerText, { marginLeft: 6 }]}>·  {safe(snapshot.trip.destination)}  ·  v{snapshot.meta.version}</Text>
        </View>
        <Text
          fixed
          style={[c.s.headerText, { position: "absolute", top: 24, right: PAD }]}
          render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
        />
        <View style={c.s.footer} fixed>
          <Text>{TEMPLATES[template].name} design · prepared for you by {safe(snapshot.agency.name)}</Text>
          <Text>{safe(snapshot.agency.website)}</Text>
        </View>
        {snapshot.segments.length > 0 && <Legs c={c} />}
        {days.length > 0 && <Days c={c} />}
        <Inclusions c={c} />
        {snapshot.options && (
          <View break>
            <OptionsPdf
              options={snapshot.options}
              ink={p.ink}
              muted={p.muted}
              accent={ACCENT_INK[template] ?? p.accent}
              paper={p.paper}
              line={alpha(p.ink, 0.15, p.paper)}
              bold={f.bold}
              display={f.display}
            />
          </View>
        )}
        <Investment c={c} />
        <Terms c={c} />
      </Page>
      <Closing c={c} />
    </Document>
  );
}
