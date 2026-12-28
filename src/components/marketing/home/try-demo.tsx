"use client";

// Section 4. Try it before signing up: pick a sample enquiry and step through
// what tripOS does with it — what it reads, the day-by-day, the price and
// profit, Budget/Standard/Premium and the customer's proposal (drawn by the
// real proposal renderer). All pre-made sample data: no AI call, no cost.
// The prices come from the app's own pricing and tax functions.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BedDouble, Car, Check, ClipboardPaste, Coffee, FileText, MapPin, Plane, Sparkles, Ticket } from "lucide-react";
import dynamic from "next/dynamic";
import { applyOverrides } from "@/lib/package-options";
import { rememberBrief } from "@/lib/preview-brief";
import { proposalTaxes } from "@/lib/proposal-taxes";
import { TEMPLATES, type TemplateId } from "@/lib/templates";
import { track, trackOncePerSession } from "@/lib/track";
import { buildProposalPricing, computePricing, type LineItemCategory } from "@/types";
import { DEMO_TAX, DEMO_TRIPS, demoPrice, type DemoTrip } from "@/lib/home-demo";
import { PhoneFrame, SampleTag, inr, rangeFill } from "./home-ui";

const STEPS = ["Enquiry", "Itinerary", "Price", "Packages", "Quotation"] as const;
const DESIGNS: TemplateId[] = ["journey", "postcard", "noir", "expedition"];

// The proposal renderer is heavy (templates, photos, framer-motion) and only the
// last step shows it, so it loads on demand; the demo warms it up after step 1.
const loadProposal = () => import("./demo-proposal");
const DemoProposal = dynamic(() => loadProposal().then((m) => m.DemoProposal), {
  ssr: false,
  loading: () => <div className="h-[820px] animate-pulse bg-[#f3efe7]" aria-hidden />,
});
const ROUNDS = [0, 100, 500, 1000];

const CAT_ICON: Record<LineItemCategory, typeof BedDouble> = {
  Hotel: BedDouble,
  Transport: Car,
  Activities: Ticket,
  Flights: Plane,
  Package: FileText,
  Other: FileText,
};

export function TryDemo({ isAuthed }: { isAuthed: boolean }) {
  const [tripId, setTripId] = useState<DemoTrip["id"]>("kerala");
  const trip = DEMO_TRIPS.find((t) => t.id === tripId)!;
  const [step, setStep] = useState(0);
  const [markup, setMarkup] = useState(trip.markupPct);
  const [roundTo, setRoundTo] = useState(trip.roundTo);
  const [optionId, setOptionId] = useState<string>("standard");
  const [agency, setAgency] = useState("");
  const [design, setDesign] = useState<TemplateId>("journey");
  const [enquiry, setEnquiry] = useState("");
  const panel = useRef<HTMLDivElement>(null);

  const touched = () => trackOncePerSession("tool_used", "home_demo", { tool: "home_demo" });

  // Fetch the proposal renderer once someone starts the demo, so step 5 opens at once.
  useEffect(() => {
    if (step >= 1) void loadProposal();
  }, [step]);

  const pickTrip = (id: DemoTrip["id"]) => {
    const t = DEMO_TRIPS.find((x) => x.id === id)!;
    setTripId(id);
    setMarkup(t.markupPct);
    setRoundTo(t.roundTo);
    setOptionId("standard");
    touched();
  };

  const go = (n: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, n)));
    touched();
    // On phones, bring the top of the window back into view after a step change.
    const el = panel.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section id="practice" aria-labelledby="demo-title" className="scroll-mt-16 bg-canvas py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Try it now · no sign-up</p>
          <h2 id="demo-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            Pick a customer message. See the quotation.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">Four sample enquiries. Pick one, then tap through the 5 steps.</p>
        </div>

        {/* enquiry picker */}
        <div role="radiogroup" aria-label="Sample enquiries" className="-mx-5 mt-10 flex snap-x gap-3 overflow-x-auto px-5 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
          {DEMO_TRIPS.map((t) => {
            const on = t.id === tripId;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pickTrip(t.id)}
                className={`w-[78vw] max-w-[300px] shrink-0 snap-start rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold lg:w-auto lg:max-w-none ${
                  on ? "border-ink bg-paper shadow-lift ring-1 ring-ink" : "border-line bg-paper/70 hover:border-line-2 hover:bg-paper"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold text-ink">{t.label}</span>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${on ? "border-ink bg-ink text-white" : "border-line-2"}`}>{on ? <Check className="h-3 w-3" /> : null}</span>
                </span>
                <span className="mt-0.5 block text-[12.5px] text-muted">{t.who}</span>
                <span className="mt-3 line-clamp-2 block rounded-xl rounded-tl-sm bg-[#e7f6ec] px-3 py-2 text-[13px] leading-snug text-ink">{t.message}</span>
              </button>
            );
          })}
        </div>

        {/* the window */}
        <div ref={panel} className="mt-6 scroll-mt-20 overflow-hidden rounded-3xl border border-line bg-paper shadow-lift">
          <div className="flex flex-wrap items-center gap-3 border-b border-line bg-paper-2 px-3 py-3 sm:px-4">
            <ol className="flex flex-1 gap-1 overflow-x-auto" aria-label="Steps">
              {STEPS.map((s, n) => (
                <li key={s} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => go(n)}
                    aria-current={n === step ? "step" : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                      n === step ? "bg-ink text-[var(--on-dark)]" : n < step ? "text-ink hover:bg-ink/5" : "text-muted hover:bg-ink/5 hover:text-ink"
                    }`}
                  >
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10.5px] font-bold ${n === step ? "bg-[#e3c98f] text-[#1a1205]" : n < step ? "bg-ok text-white" : "bg-ink/[0.07]"}`}>
                      {n < step ? <Check className="h-3 w-3" /> : n + 1}
                    </span>
                    <span className={n === step ? "" : "hidden sm:inline"}>{s}</span>
                  </button>
                </li>
              ))}
            </ol>
            <SampleTag className="hidden lg:inline-flex">Sample data · prepared in advance</SampleTag>
          </div>

          <div className="min-h-[460px] p-4 sm:p-6 md:p-8" aria-live="polite">
            <div key={`${trip.id}-${step}`} className="tc-swap">
              {step === 0 && <EnquiryStep trip={trip} />}
              {step === 1 && <ItineraryStep trip={trip} />}
              {step === 2 && <PriceStep trip={trip} markup={markup} setMarkup={setMarkup} roundTo={roundTo} setRoundTo={setRoundTo} />}
              {step === 3 && <PackagesStep trip={trip} markup={markup} roundTo={roundTo} optionId={optionId} setOptionId={setOptionId} />}
              {step === 4 && (
                <ProposalStep
                  trip={trip}
                  markup={markup}
                  roundTo={roundTo}
                  optionId={optionId}
                  agency={agency}
                  setAgency={setAgency}
                  design={design}
                  setDesign={setDesign}
                  enquiry={enquiry}
                  setEnquiry={setEnquiry}
                  isAuthed={isAuthed}
                />
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line bg-paper-2 px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => go(step - 1)}
              disabled={step === 0}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink transition hover:bg-ink/5 disabled:opacity-0"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <span className="text-center text-[12.5px] text-muted">Step {step + 1} of {STEPS.length}<span className="lg:hidden"> · sample data</span></span>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => go(step + 1)}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-[var(--on-dark)] transition hover:bg-ink/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                {["Make the itinerary", "Add your price", "Make 3 packages", "See the quotation"][step]} <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <Link
                href={isAuthed ? "/trips/new" : "/signup"}
                onClick={() => {
                  if (enquiry.trim().length >= 4) rememberBrief(enquiry);
                  if (!isAuthed) track("cta_clicked", { cta: "demo_create", trip: trip.id });
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#c8a96a] px-5 py-2.5 text-sm font-semibold text-[#1a1205] transition hover:bg-[#d6b97f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                Create one for my customer <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// --- step 1 -------------------------------------------------------------------

function EnquiryStep({ trip }: { trip: DemoTrip }) {
  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-8">
      <div className="overflow-hidden rounded-2xl bg-[#0b141a] text-white">
        <p className="flex items-center gap-2.5 bg-[#1f2c33] px-4 py-3 text-sm">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#25d366]/25 text-[11px] font-semibold text-[#9fe8bf]">
            {trip.from.name.split(" ").map((p) => p[0]).join("")}
          </span>
          <span className="leading-tight">{trip.from.name}<span className="block text-[11px] text-white/50">WhatsApp</span></span>
        </p>
        <div className="space-y-3 px-4 py-5">
          <p className="max-w-[90%] rounded-2xl rounded-tl-sm bg-[#202c33] px-3.5 py-2.5 text-[15px] leading-snug">
            {trip.message}
            <span className="mt-1 block text-right text-[10px] text-white/60">{trip.from.time}</span>
          </p>
          <p className="ml-auto w-max rounded-2xl rounded-tr-sm bg-[#005c4b] px-3.5 py-2 text-[14px]">Sure! Sending options shortly.</p>
        </div>
        <p className="flex items-center gap-2 border-t border-white/10 px-4 py-3 text-[13px] text-white/70">
          <ClipboardPaste className="h-4 w-4 text-[#e3c98f]" /> Copy the message, paste it into tripOS
        </p>
      </div>

      <div>
        <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-gold-deep"><Sparkles className="h-4 w-4" /> What tripOS finds</p>
        <dl className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
          {trip.brief.map((b, i) => (
            <div key={b.label} className="tc-rise flex items-center gap-3 px-4 py-3" style={{ animationDelay: `${0.08 + i * 0.09}s` }}>
              <dt className="w-[38%] shrink-0 text-[13px] text-muted">{b.label}</dt>
              <dd className="flex flex-1 items-center justify-between gap-3 text-[15px] font-medium text-ink">
                {b.value}
                <Check aria-hidden className="h-4 w-4 shrink-0 text-ok" />
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13px] text-muted">You can change any of this.</p>
      </div>
    </div>
  );
}

// --- step 2 -------------------------------------------------------------------

function mealLabel(d: DemoTrip["itinerary"]["days"][number]): string | null {
  const m = d.meals;
  if (!m) return null;
  const parts = [m.breakfast && "Breakfast", m.lunch && "Lunch", m.dinner && "Dinner"].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function ItineraryStep({ trip }: { trip: DemoTrip }) {
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-2xl text-ink md:text-3xl">{trip.trip.destination}, {trip.trip.days} days</p>
          <p className="mt-1 max-w-2xl text-[15px] text-ink-2">{trip.itinerary.summary}</p>
        </div>
        <p className="rounded-full bg-ok-soft px-3 py-1 text-[12.5px] font-medium text-ok-ink">Ready. Edit any day.</p>
      </div>
      <ol className="mt-5 grid gap-3 lg:grid-cols-2">
        {trip.itinerary.days.map((d, i) => (
          <li key={i} className="tc-rise flex gap-3 rounded-2xl border border-line bg-white p-3.5 sm:p-4" style={{ animationDelay: `${0.05 + i * 0.08}s` }}>
            <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-gold-soft font-display text-gold-deep">
              <span className="text-[9px] font-sans font-semibold uppercase tracking-wider">Day</span>
              <span className="-mt-0.5 text-lg leading-none">{i + 1}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold leading-snug text-ink">{d.title}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted"><MapPin className="h-3 w-3" /> {d.city}</p>
              {d.activities?.length ? (
                <p className="mt-1.5 text-[13px] leading-snug text-ink-2">{d.activities.join(" · ")}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {d.hotel ? <span className="inline-flex items-center gap-1 rounded-full bg-paper-2 px-2 py-0.5 text-[11.5px] text-ink ring-1 ring-line"><BedDouble className="h-3 w-3" /> {d.hotel}</span> : null}
                {mealLabel(d) ? <span className="inline-flex items-center gap-1 rounded-full bg-paper-2 px-2 py-0.5 text-[11.5px] text-ink ring-1 ring-line"><Coffee className="h-3 w-3" /> {mealLabel(d)}</span> : null}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

// --- step 3 -------------------------------------------------------------------

function PriceStep({
  trip,
  markup,
  setMarkup,
  roundTo,
  setRoundTo,
}: {
  trip: DemoTrip;
  markup: number;
  setMarkup: (n: number) => void;
  roundTo: number;
  setRoundTo: (n: number) => void;
}) {
  const items = trip.costs.map((c, i) => ({ id: `c${i}`, category: c.category, label: c.label, cost: c.cost }));
  const p = computePricing({ items, markupPct: markup, roundTo });
  const taxes = proposalTaxes(p.sellingPrice, { ...DEMO_TAX, overseas: trip.overseas, packageLike: true });
  const per = Math.round(p.sellingPrice / trip.trip.travelers);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8">
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">Your costs · private</p>
        <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
          {trip.costs.map((c, i) => {
            const Icon = CAT_ICON[c.category];
            return (
              <li key={i} className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-paper-2 text-ink ring-1 ring-line"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1 text-[14px] leading-snug text-ink">{c.label}</span>
                <span className="font-mono text-[14px] tabular-nums text-ink">{inr(c.cost)}</span>
              </li>
            );
          })}
          <li className="flex items-center justify-between px-4 py-3 text-[14px] font-semibold text-ink">
            <span>Total cost</span>
            <span className="font-mono tabular-nums">{inr(p.totalCost)}</span>
          </li>
        </ul>
        <p className="mt-3 text-[13px] text-muted">From your supplier or your own rates. Your customer never sees these.</p>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-white p-4">
          <label htmlFor="demo-markup" className="flex items-center justify-between text-[14px] font-medium text-ink">
            Your markup <span className="font-mono text-[15px] tabular-nums">{markup}%</span>
          </label>
          <input
            id="demo-markup"
            type="range"
            min={0}
            max={40}
            step={1}
            value={markup}
            onChange={(e) => setMarkup(Number(e.target.value))}
            className="tc-range mt-3 w-full"
            style={rangeFill(markup, 0, 40)}
          />
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-[14px] font-medium text-ink">Round off to</span>
            <div className="flex gap-1" role="group" aria-label="Round off to">
              {ROUNDS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={roundTo === r}
                  onClick={() => setRoundTo(r)}
                  className={`rounded-full px-2.5 py-1 text-[12.5px] font-medium ring-1 transition ${roundTo === r ? "bg-ink text-[var(--on-dark)] ring-ink" : "text-ink ring-line hover:ring-line-2"}`}
                >
                  {r ? inr(r) : "Exact"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#0c1620] p-5 text-white">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">Selling price</p>
              <p className="mt-1 font-display text-4xl tabular-nums">{inr(p.sellingPrice)}</p>
              <p className="mt-1 text-[13px] text-white/60">{inr(per)} per person · {trip.trip.travelers} travellers</p>
            </div>
            <div className="text-right">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">Your profit</p>
              <p className="mt-1 font-display text-3xl tabular-nums text-[#9fe0bd]">{inr(p.profit)}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-1.5 border-t border-white/10 pt-4 text-[13.5px]">
            <div className="flex justify-between text-white/70"><dt>Package price</dt><dd className="font-mono tabular-nums">{inr(p.sellingPrice)}</dd></div>
            {taxes?.gst?.amount ? (
              <div className="flex justify-between text-white/70"><dt>GST {taxes.gst.ratePct}%</dt><dd className="font-mono tabular-nums">{inr(taxes.gst.amount)}</dd></div>
            ) : null}
            {taxes?.tcs ? (
              <div className="flex justify-between text-white/70"><dt>TCS {taxes.tcs.ratePct}% (overseas package)</dt><dd className="font-mono tabular-nums">{inr(taxes.tcs.amount)}</dd></div>
            ) : null}
            <div className="flex justify-between pt-1 font-semibold text-white"><dt>Customer pays</dt><dd className="font-mono tabular-nums">{inr(taxes?.payable ?? p.sellingPrice)}</dd></div>
          </dl>
        </div>
        <p className="text-[13px] text-muted">Move the markup. See your profit change.</p>
      </div>
    </div>
  );
}

// --- step 4 -------------------------------------------------------------------

function PackagesStep({
  trip,
  markup,
  roundTo,
  optionId,
  setOptionId,
}: {
  trip: DemoTrip;
  markup: number;
  roundTo: number;
  optionId: string;
  setOptionId: (id: string) => void;
}) {
  return (
    <div>
      <p className="text-[15px] text-ink-2">Same trip, three prices. Pick one to show in the quotation.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {trip.options.map((o, i) => {
          const p = demoPrice(o.cost, markup, roundTo, trip.overseas);
          const on = o.id === optionId;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => setOptionId(o.id)}
              className={`tc-rise relative flex flex-col rounded-2xl border bg-white p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${on ? "border-ink ring-2 ring-ink" : "border-line hover:border-line-2"}`}
              style={{ animationDelay: `${0.05 + i * 0.1}s` }}
            >
              {o.badge ? (
                <span className="absolute -top-2.5 left-4 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold text-[var(--on-dark)]">
                  {o.badge === "RECOMMENDED" ? "Recommended" : "Best value"}
                </span>
              ) : null}
              <span className="font-display text-2xl text-ink">{o.name}</span>
              <span className="mt-1 text-[13px] leading-snug text-muted">{o.stay}</span>
              <span className="mt-3 font-display text-3xl tabular-nums text-ink">{inr(p.sellingPrice)}</span>
              <span className="text-[12.5px] text-muted">{inr(p.sellingPrice / trip.trip.travelers)} per person</span>
              <ul className="mt-3 flex-1 space-y-1">
                {o.highlights.map((h) => (
                  <li key={h} className="flex gap-1.5 text-[13px] text-ink-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />{h}</li>
                ))}
              </ul>
              <span className="mt-4 flex items-center justify-between rounded-xl bg-paper-2 px-3 py-2 text-[12.5px] ring-1 ring-line">
                <span className="text-muted">Your profit</span>
                <b className="font-mono tabular-nums text-ok-ink">{inr(p.profit)}</b>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-[13px] text-muted">The customer sees all three on one link, with your selling prices only.</p>
    </div>
  );
}

// --- step 5 -------------------------------------------------------------------

function ProposalStep({
  trip,
  markup,
  roundTo,
  optionId,
  agency,
  setAgency,
  design,
  setDesign,
  enquiry,
  setEnquiry,
  isAuthed,
}: {
  trip: DemoTrip;
  markup: number;
  roundTo: number;
  optionId: string;
  agency: string;
  setAgency: (s: string) => void;
  design: TemplateId;
  setDesign: (t: TemplateId) => void;
  enquiry: string;
  setEnquiry: (s: string) => void;
  isAuthed: boolean;
}) {
  const option = trip.options.find((o) => o.id === optionId) ?? trip.options[1];
  const itinerary = useMemo(
    () => (option.days ? applyOverrides(trip.itinerary, { days: option.days }) : trip.itinerary),
    [trip, option],
  );
  const pricing = useMemo(() => {
    const travelers = trip.trip.travelers;
    if (option.id === "standard") {
      const items = trip.costs.map((c, i) => ({ id: `c${i}`, category: c.category, label: c.label, cost: c.cost }));
      const pr = buildProposalPricing({ items, markupPct: markup, roundTo, travelers });
      return { ...pr, taxes: proposalTaxes(pr.total, { ...DEMO_TAX, overseas: trip.overseas, packageLike: true }) };
    }
    const total = demoPrice(option.cost, markup, roundTo, trip.overseas).sellingPrice;
    const pr = buildProposalPricing({ items: [{ id: option.id, category: "Package", label: "Package", cost: total }], markupPct: 0, travelers });
    return { ...pr, taxes: proposalTaxes(total, { ...DEMO_TAX, overseas: trip.overseas, packageLike: true }) };
  }, [trip, option, markup, roundTo]);
  const name = agency.trim() || "Your Agency";

  // Scroll the phone back to the top when the trip or design changes.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [trip.id, design, optionId]);

  return (
    <div className="grid gap-8 md:grid-cols-[0.95fr_1.05fr] md:items-start">
      <div className="order-2 space-y-5 md:order-1">
        <div>
          <p className="font-display text-2xl text-ink md:text-3xl">This is what {trip.recipient.split(" ")[0]} gets</p>
          <p className="mt-1 text-[15px] text-ink-2">Your quotation, with your agency name and your price. Scroll inside the phone.</p>
        </div>

        <label className="block">
          <span className="text-[14px] font-medium text-ink">Your agency name</span>
          <input
            value={agency}
            onChange={(e) => setAgency(e.target.value.slice(0, 40))}
            placeholder="Your Agency"
            autoComplete="organization"
            className="mt-1.5 block w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] text-ink outline-none transition focus:border-ink focus:ring-2 focus:ring-gold/40"
          />
        </label>

        <div>
          <p className="text-[14px] font-medium text-ink">Design</p>
          <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Proposal design">
            {DESIGNS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={design === d}
                onClick={() => setDesign(d)}
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 transition ${design === d ? "bg-ink text-[var(--on-dark)] ring-ink" : "bg-white text-ink ring-line hover:ring-line-2"}`}
              >
                <span aria-hidden className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: TEMPLATES[d].palette.surface }} />
                {TEMPLATES[d].name}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted">8 designs to choose from, for the link and the PDF.</p>
        </div>

        <div className="rounded-2xl border border-line bg-[#efeae2] p-3">
          <p className="text-[12px] font-medium text-muted">Shared on WhatsApp</p>
          <div className="mt-2 rounded-xl bg-[#d9fdd3] p-3 text-[13.5px] leading-snug text-ink">
            Hi {trip.recipient.split(" ")[0]}, your {trip.trip.destination} trip quotation is ready ✨ 3 options to compare. Tap the link to see what each includes.
            <span className="mt-2 block truncate rounded-lg bg-white/70 px-2.5 py-1.5 font-mono text-[11.5px] text-ink-2">thetripos.com/share/…</span>
          </div>
        </div>

        {!isAuthed && (
          <div className="rounded-2xl border border-[var(--gold-line)] bg-gold-soft/50 p-4">
            <label htmlFor="demo-enquiry" className="text-[14px] font-semibold text-ink">Have a real enquiry? Paste it here.</label>
            <p className="mt-0.5 text-[12.5px] text-muted">After you sign up, your first quotation starts from it. We keep it only in this browser tab.</p>
            <textarea
              id="demo-enquiry"
              rows={3}
              value={enquiry}
              onChange={(e) => setEnquiry(e.target.value.slice(0, 300))}
              placeholder="e.g. Andaman honeymoon, 5 nights in March, budget 1 lakh"
              className="mt-2 block w-full resize-none rounded-xl border border-line bg-white px-3 py-2 text-[14px] text-ink outline-none focus:border-ink focus:ring-2 focus:ring-gold/40"
            />
            <Link
              href="/signup"
              onClick={() => {
                if (enquiry.trim().length >= 4) rememberBrief(enquiry);
                track("cta_clicked", { cta: "demo_create", trip: trip.id });
              }}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-[15px] font-semibold text-[var(--on-dark)] transition hover:bg-ink/90"
            >
              Create one for my customer <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="mt-2 text-center text-[12px] text-muted">Free. No card needed for your first quotation.</p>
          </div>
        )}
      </div>

      <div className="order-1 md:order-2">
        <div className="mx-auto w-[290px] sm:w-[320px]">
          <PhoneFrame>
            <div ref={scroller} className="h-[560px] overflow-y-auto overscroll-contain sm:h-[620px]" tabIndex={0} aria-label="Sample proposal, scrollable">
              <DemoProposal
                  template={design}
                  trip={trip.trip}
                  itinerary={itinerary}
                  pricing={pricing}
                  agency={{ name, terms: "50% advance to confirm, balance 15 days before travel. Prices are subject to availability on the booking date." }}
                  recipientName={trip.recipient}
                  meta={{ version: 1 }}
                />
            </div>
          </PhoneFrame>
          <div className="mt-3 flex justify-center">
            <SampleTag>Real tripOS design · sample data</SampleTag>
          </div>
        </div>
      </div>
    </div>
  );
}
