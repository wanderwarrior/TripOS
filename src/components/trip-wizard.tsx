"use client";

import { useCallback, useMemo, useState, useTransition, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Car,
  Globe,
  Loader2,
  MapPin,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SuggestInput, type Suggestion } from "@/components/ui/suggest-input";
import { createTripAction, type CreateTripInput } from "@/server/actions/trips";
import { GeneratingScreen } from "@/components/generating-screen";
import {
  activitiesFor,
  findActivity,
  findRegion,
  getCity,
  getRegion,
  normalize,
  searchCities,
  searchDestinations,
  suggestDays,
  type DayShape,
} from "@/lib/catalog";
import { DEFAULT_MEAL_PLAN, MEAL_PLANS } from "@/lib/meal-plans";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/action-error";

const STEPS = [
  { key: "where", title: "Where to?" },
  { key: "route", title: "Your route" },
  { key: "activities", title: "Activities by day" },
  { key: "who", title: "Travellers" },
] as const;

// Leisure is the neutral default: Luxury would set a luxury tone (and say
// "Luxury" on the proposal) for every trip whose agent didn't change it.
const TRAVEL_TYPES: CreateTripInput["travelType"][] = [
  "Leisure",
  "Family",
  "Honeymoon",
  "Luxury",
  "Budget",
];

// Sensible defaults — the wizard no longer asks for these; they can still be
// fine-tuned later in the trip workspace.
const DEFAULT_HOTEL: CreateTripInput["hotelType"] = "Boutique";
const DEFAULT_PACE: CreateTripInput["pace"] = "Moderate";

const DEFAULT_MEAL = DEFAULT_MEAL_PLAN;

let _id = 0;
const uid = () => `r${_id++}`;

type Stop = { id: string; city: string; nights: number; mealPlan: string };
/** `auto`: pre-filled from the library; replaced if the route changes. */
type DayActivity = { id: string; day: number; text: string; auto?: boolean };

const QUICK_DESTINATIONS = [
  "Thailand", "Dubai", "Bali", "Singapore & Malaysia", "Vietnam", "Europe", "Kerala", "Jammu & Kashmir",
];

type PrefillFromLead = {
  contactId: string;
  leadName: string;
  destination?: string | null;
  startDate?: string | null;
  days?: number | null;
  travelers?: number | null;
  budget?: number | null;
  notes?: string | null;
};

export function TripWizard({ prefill }: { prefill?: PrefillFromLead }) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // --- form state ---
  const [destination, setDestination] = useState(prefill?.destination ?? "");
  const [regionId, setRegionId] = useState<string | null>(
    () => findRegion(prefill?.destination)?.id ?? null
  );
  const [travelType, setTravelType] =
    useState<CreateTripInput["travelType"]>("Leisure");
  const [startDate, setStartDate] = useState<string>(prefill?.startDate ?? "");

  const [stops, setStops] = useState<Stop[]>([
    { id: uid(), city: "", nights: 2, mealPlan: DEFAULT_MEAL },
  ]);

  const [activities, setActivities] = useState<DayActivity[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [autoFill, setAutoFill] = useState(true);
  const [filledFor, setFilledFor] = useState("");

  const [adults, setAdults] = useState(prefill?.travelers ?? 2);
  const [children, setChildren] = useState(0);
  const [childAges, setChildAges] = useState("");
  const [budget, setBudget] = useState<number | null>(prefill?.budget ?? null);
  const [notes, setNotes] = useState(prefill?.notes ?? "");

  // --- derived: route → day map (one entry per day incl. departure) ---
  const dayMap = useMemo(() => {
    const map: { city: string; mealPlan: string; departure?: boolean }[] = [];
    for (const s of stops) {
      const n = Math.max(0, Math.floor(s.nights));
      for (let i = 0; i < n; i++)
        map.push({ city: s.city.trim(), mealPlan: s.mealPlan });
    }
    if (map.length > 0) {
      const last = stops[stops.length - 1];
      map.push({ city: last.city.trim(), mealPlan: last.mealPlan, departure: true });
    }
    return map;
  }, [stops]);

  const totalNights = useMemo(
    () => stops.reduce((s, x) => s + Math.max(0, Math.floor(x.nights)), 0),
    [stops]
  );
  const totalDays = dayMap.length; // nights + 1 (departure)

  const dayShapes: DayShape[] = useMemo(
    () =>
      dayMap.map((d, i) => ({
        city: d.city,
        index: i,
        arrival: i === 0,
        departure: Boolean(d.departure) && i > 0,
        transfer: i > 0 && !d.departure && normalize(d.city) !== normalize(dayMap[i - 1].city),
      })),
    [dayMap]
  );
  const travelMonth = startDate ? new Date(startDate).getMonth() + 1 : null;
  const region = getRegion(regionId);

  // --- stop helpers ---
  function addStop() {
    setStops((s) => [...s, { id: uid(), city: "", nights: 2, mealPlan: DEFAULT_MEAL }]);
  }
  function removeStop(id: string) {
    setStops((s) => (s.length > 1 ? s.filter((x) => x.id !== id) : s));
  }
  function updateStop(id: string, p: Partial<Stop>) {
    setStops((s) => s.map((x) => (x.id === id ? { ...x, ...p } : x)));
  }

  function pickDestination(key: string) {
    const [kind, id] = key.split(":");
    const r = kind === "region" ? getRegion(id) : getRegion(getCity(id)?.region);
    const city = kind === "city" ? getCity(id) : r?.cities.length === 1 ? getCity(r.cities[0]) : undefined;
    setDestination(kind === "city" ? (city?.name ?? destination) : (r?.name ?? destination));
    setRegionId(r?.id ?? null);
    if (city) {
      setStops((s) =>
        s.length === 1 && !s[0].city.trim() ? [{ ...s[0], city: city.name }] : s
      );
    }
  }

  /** Add a popular city: fills the first empty stop, else adds a stop. */
  function addCity(name: string) {
    setStops((s) => {
      const empty = s.find((x) => !x.city.trim());
      if (empty) return s.map((x) => (x.id === empty.id ? { ...x, city: name } : x));
      return [...s, { id: uid(), city: name, nights: 2, mealPlan: s[s.length - 1]?.mealPlan ?? DEFAULT_MEAL }];
    });
  }

  /**
   * Pre-fill each day the agent hasn't planned with well-known activities
   * from the library. Re-runs only when the route, travel type or month
   * changed, and never touches what the agent added themselves.
   */
  function fillDays(force = false) {
    const signature = JSON.stringify([dayShapes, travelType, travelMonth]);
    if (!force && signature === filledFor) return;
    setFilledFor(signature);
    setActivities((current) => {
      const own = current.filter((a) => !a.auto && a.day <= totalDays);
      const plan = suggestDays(dayShapes, {
        travelType,
        month: travelMonth,
        taken: own.map((a) => a.text),
      });
      const auto = plan.flatMap((list, i) =>
        own.some((a) => a.day === i + 1)
          ? []
          : list.map((a) => ({ id: uid(), day: i + 1, text: a.name, auto: true }))
      );
      return [...own, ...auto];
    });
  }

  function toggleAutoFill() {
    const next = !autoFill;
    setAutoFill(next);
    if (next) fillDays(true);
    else {
      setActivities((a) => a.filter((x) => !x.auto));
      setFilledFor("");
    }
  }

  function addActivity(day: number, text: string) {
    const clean = text.trim();
    if (!clean) return;
    setActivities((a) =>
      a.some((x) => x.day === day && normalize(x.text) === normalize(clean))
        ? a
        : [...a, { id: uid(), day, text: clean }]
    );
    setDrafts((d) => ({ ...d, [day]: "" }));
  }
  function removeActivity(id: string) {
    setActivities((a) => a.filter((x) => x.id !== id));
  }

  const destinationSuggestions = useCallback(
    (q: string): Suggestion[] =>
      searchDestinations(q).map((h) => ({
        key: `${h.kind}:${h.id}`,
        label: h.name,
        sub: h.sub,
        icon: h.kind === "city" ? <MapPin className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />,
      })),
    []
  );
  const citySuggestions = useCallback(
    (q: string): Suggestion[] =>
      searchCities(q, regionId).map((c) => ({
        key: c.id,
        label: c.name,
        sub: c.label,
        icon: <MapPin className="h-3.5 w-3.5" />,
      })),
    [regionId]
  );

  function next() {
    setError(null);
    if (step === 0 && destination.trim().length < 2) {
      setError("Tell us the country or region you're heading to.");
      return;
    }
    if (step === 1) {
      if (stops.some((s) => s.city.trim().length < 2)) {
        setError("Give every stop a city name.");
        return;
      }
      if (totalNights < 1) {
        setError("Add at least one night.");
        return;
      }
      if (totalDays > 30) {
        setError("That's a long one — keep it under 30 days.");
        return;
      }
      if (autoFill) fillDays();
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }
  function prev() {
    setError(null);
    setStep((s) => Math.max(s - 1, 0));
  }

  function submit() {
    setError(null);
    if (budget != null && (!Number.isInteger(budget) || budget < 0)) {
      setError("Enter a budget in whole rupees of zero or more.");
      return;
    }
    if (adults + children < 1) {
      setError("Add at least one traveller.");
      return;
    }

    const dayPlans = dayMap.map((d, i) => ({
      city: d.city || null,
      mealPlan: d.mealPlan || null,
      activities: activities
        .filter((a) => a.day === i + 1)
        .map((a) => a.text.trim())
        .filter(Boolean),
    }));

    const partyBits = [`${adults} adult${adults === 1 ? "" : "s"}`];
    if (children > 0) {
      partyBits.push(
        `${children} child${children === 1 ? "" : "ren"}${
          childAges.trim() ? ` (ages ${childAges.trim()})` : ""
        }`
      );
    }
    const routeLine = stops
      .filter((s) => s.city.trim())
      .map((s) => `${s.nights}N ${s.city.trim()}`)
      .join(" · ");
    const composedNotes = [
      `Party: ${partyBits.join(", ")}.`,
      routeLine ? `Route: ${routeLine}.` : "",
      notes.trim(),
    ]
      .filter(Boolean)
      .join("\n");

    const payload: CreateTripInput = {
      destination: destination.trim(),
      days: Math.max(1, totalDays),
      travelers: adults + children,
      startDate: startDate || null,
      budget: budget,
      travelType,
      pace: DEFAULT_PACE,
      hotelType: DEFAULT_HOTEL,
      interests: [],
      notes: composedNotes,
      contactId: prefill?.contactId ?? null,
      dayPlans,
      party: {
        adults,
        children,
        childAges: (childAges.match(/\d{1,2}/g) ?? []).map(Number).filter((a) => a < 18).slice(0, children),
      },
    };

    startTransition(async () => {
      try {
        await createTripAction(payload);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Something went wrong.";
        if (msg.includes("NEXT_REDIRECT")) throw e;
        setError(errorMessage(e, "Something went wrong."));
      }
    });
  }

  return (
    <div className="mx-auto max-w-2xl">
      {isPending && (
        <GeneratingScreen
          destination={destination}
          days={Math.max(1, totalDays)}
          stops={stops.map((s) => ({ city: s.city, nights: s.nights }))}
        />
      )}
      {prefill && (
        <div className="mb-6 flex items-center justify-center">
          <span className="inline-flex items-center gap-2 rounded-[6px] border border-line bg-paper px-4 py-1.5 text-xs uppercase tracking-[0.2em] text-muted">
            For contact
            <span className="text-ink font-medium normal-case tracking-normal">
              {prefill.leadName}
            </span>
          </span>
        </div>
      )}
      <Stepper current={step} total={STEPS.length} />

      <div className="mt-10 rounded-lg border border-line bg-paper p-8 md:p-12 shadow-soft">
        <AnimatePresence mode="wait">
          <motion.div
            key={STEPS[step].key}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="tc-eyebrow gold">
              Step {step + 1} of {STEPS.length}
            </p>
            <h2 className="mt-2 font-display text-3xl md:text-4xl text-ink">
              {STEPS[step].title}
            </h2>

            <div className="mt-8 space-y-6">
              {/* STEP 0 — destination + type + date */}
              {step === 0 && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="destination">Country or region</Label>
                    <SuggestInput
                      id="destination"
                      placeholder="Start typing: Thailand, Dubai, Kerala…"
                      value={destination}
                      onChange={(t) => {
                        setDestination(t);
                        setRegionId(findRegion(t)?.id ?? null);
                      }}
                      suggest={destinationSuggestions}
                      onPick={(sug) => pickDestination(sug.key)}
                      autoHighlight
                      autoFocus
                    />
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {QUICK_DESTINATIONS.map((name) => {
                        const hit = searchDestinations(name, 1)[0];
                        if (!hit) return null;
                        const on = normalize(destination) === normalize(hit.name);
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => pickDestination(`${hit.kind}:${hit.id}`)}
                            className={cn(
                              "rounded-full border px-3 py-1 text-xs transition-colors",
                              on
                                ? "border-inkwash bg-inkwash text-[var(--on-dark)]"
                                : "border-line bg-paper-2 text-ink hover:border-[var(--gold-line)]"
                            )}
                          >
                            {hit.name}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted pt-1">
                      The big picture. You&apos;ll add the cities next.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Travel type</Label>
                    <Pills
                      options={TRAVEL_TYPES}
                      value={travelType}
                      onChange={(v) =>
                        setTravelType(v as CreateTripInput["travelType"])
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="startDate">Start date (optional)</Label>
                    <Input
                      id="startDate"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                </>
              )}

              {/* STEP 1 — route: city + nights + meal plan */}
              {step === 1 && (
                <>
                  <div className="space-y-3">
                    {stops.map((s, i) => (
                      <div
                        key={s.id}
                        className="rounded-[10px] border border-line bg-paper-2 p-3"
                      >
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-gold-soft text-gold-deep">
                            <MapPin className="h-3.5 w-3.5" />
                          </span>
                          <SuggestInput
                            aria-label={`City ${i + 1}`}
                            placeholder={`City ${i + 1}, e.g. ${
                              (region && getCity(region.cities[Math.min(i, region.cities.length - 1)])?.name) ||
                              (i === 0 ? "Bangkok" : "Pattaya")
                            }`}
                            value={s.city}
                            onChange={(t) => updateStop(s.id, { city: t })}
                            suggest={citySuggestions}
                            onPick={(sug) => updateStop(s.id, { city: sug.label })}
                            autoHighlight
                            className="flex-1"
                          />
                          {stops.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeStop(s.id)}
                              className="h-9 w-9 shrink-0 rounded-[8px] border border-line text-muted hover:text-bad hover:border-bad-soft transition-colors flex items-center justify-center"
                              aria-label="Remove stop"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              min={1}
                              max={30}
                              value={s.nights}
                              onChange={(e) =>
                                updateStop(s.id, {
                                  nights: Number(e.target.value || 0),
                                })
                              }
                              className="w-20 text-center tabular-nums"
                              aria-label="Nights"
                            />
                            <span className="text-sm text-muted">
                              night{s.nights === 1 ? "" : "s"}
                            </span>
                          </div>
                          <Select
                            value={s.mealPlan}
                            onValueChange={(v) => updateStop(s.id, { mealPlan: v })}
                          >
                            <SelectTrigger className="text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {MEAL_PLANS.map((m) => (
                                <SelectItem key={m.value} value={m.value}>
                                  {m.short}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Button variant="outline" size="sm" onClick={addStop}>
                    <Plus className="h-3.5 w-3.5" />
                    Add another city
                  </Button>
                  {region && region.cities.length > 1 && (
                    <div className="space-y-2">
                      <p className="text-[11px] uppercase tracking-[0.2em] text-muted">
                        Popular in {region.name}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {region.cities
                          .map((id) => getCity(id))
                          .filter((c) => c && !stops.some((x) => normalize(x.city) === normalize(c.name)))
                          .slice(0, 10)
                          .map((c) => (
                            <button
                              key={c!.id}
                              type="button"
                              onClick={() => addCity(c!.name)}
                              className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink hover:border-[var(--gold-line)] transition-colors"
                            >
                              <Plus className="h-3 w-3 text-gold-deep" />
                              {c!.name}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                  {totalNights > 0 && (
                    <p className="text-sm text-muted">
                      <span className="font-mono tabular-nums text-ink font-medium">
                        {totalNights}
                      </span>{" "}
                      night{totalNights === 1 ? "" : "s"} ·{" "}
                      <span className="font-mono tabular-nums text-ink font-medium">
                        {totalDays}
                      </span>{" "}
                      days{" "}
                      <span className="text-faint">(incl. departure day)</span>
                    </p>
                  )}
                </>
              )}

              {/* STEP 2 — activities by day */}
              {step === 2 && (
                <>
                  <div className="-mt-2 flex items-start justify-between gap-4">
                    <p className="text-sm text-muted">
                      {autoFill
                        ? "We've pre-filled well-known activities from our checked list. Remove any, add your own, or tap an idea."
                        : "Add what they want to do on each day. Days you leave empty become free days."}
                    </p>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoFill}
                      onClick={toggleAutoFill}
                      className="flex shrink-0 items-center gap-2 text-xs text-muted"
                    >
                      <span
                        className={cn(
                          "relative h-5 w-9 rounded-full transition-colors",
                          autoFill ? "bg-gold-deep" : "bg-line"
                        )}
                      >
                        <span
                          className={cn(
                            "absolute top-0.5 h-4 w-4 rounded-full bg-paper shadow-soft transition-all",
                            autoFill ? "left-[18px]" : "left-0.5"
                          )}
                        />
                      </span>
                      Pre-fill
                    </button>
                  </div>

                  <div className="space-y-3">
                    {dayShapes.map((shape, i) => {
                      const day = i + 1;
                      const city = shape.city;
                      const dayActs = activities.filter((a) => a.day === day);
                      const onTrip = new Set(activities.map((a) => normalize(a.text)));
                      const ideas = activitiesFor(city, { travelType })
                        .filter((a) => !onTrip.has(normalize(a.name)))
                        .filter((a) => !a.months || !travelMonth || a.months.includes(travelMonth))
                        .slice(0, shape.departure ? 0 : 4);
                      return (
                        <div key={i} className="rounded-[10px] border border-line bg-paper-2 p-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-gold-deep">
                              Day {day}
                            </span>
                            <span className="text-sm font-medium text-ink truncate">{city || "—"}</span>
                            {shape.arrival && <DayBadge icon={<PlaneLanding className="h-3 w-3" />} label="Arrival" />}
                            {shape.transfer && <DayBadge icon={<Car className="h-3 w-3" />} label="Transfer" />}
                            {shape.departure && <DayBadge icon={<PlaneTakeoff className="h-3 w-3" />} label="Departure" />}
                          </div>

                          {dayActs.length > 0 && (
                            <ul className="mt-2 space-y-1.5">
                              {dayActs.map((a) => {
                                const lib = findActivity(city, a.text);
                                return (
                                  <li
                                    key={a.id}
                                    className="flex items-start gap-2 rounded-[8px] border border-line bg-paper px-3 py-2"
                                  >
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-deep" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm text-ink">
                                        {a.text}
                                        {lib && (
                                          <span className="ml-2 text-xs text-muted">{lib.duration}</span>
                                        )}
                                      </p>
                                      {lib && (
                                        <p className="text-xs text-muted line-clamp-1" title={lib.blurb}>
                                          {lib.blurb}
                                        </p>
                                      )}
                                    </div>
                                    {a.auto && (
                                      <span title="Suggested from the TripOS library" className="mt-0.5 text-gold-deep">
                                        <Sparkles className="h-3.5 w-3.5" />
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => removeActivity(a.id)}
                                      className="mt-0.5 text-muted hover:text-bad"
                                      aria-label={`Remove ${a.text}`}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          {dayActs.length === 0 && (
                            <p className="mt-1.5 text-xs text-faint italic">
                              {shape.departure
                                ? "Check-out and departure transfer."
                                : shape.arrival
                                  ? "Arrival and check-in, the rest of the day at leisure."
                                  : "Free day at leisure."}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <SuggestInput
                              aria-label={`Add an activity to day ${day}`}
                              placeholder={city ? `Add an activity in ${city}…` : "Add an activity…"}
                              value={drafts[day] ?? ""}
                              onChange={(t) => setDrafts((d) => ({ ...d, [day]: t }))}
                              suggest={(q) => {
                                const key = normalize(q);
                                return activitiesFor(city, { travelType })
                                  .filter((a) => !dayActs.some((x) => normalize(x.text) === normalize(a.name)))
                                  .filter((a) => !key || normalize(a.name).includes(key))
                                  .slice(0, 8)
                                  .map((a) => ({ key: a.id, label: a.name, sub: a.duration }));
                              }}
                              onPick={(sug) => addActivity(day, sug.label)}
                              onEnter={(text) => addActivity(day, text)}
                              className="min-w-[200px] flex-1"
                              inputClassName="h-8 text-xs"
                            />
                            {ideas.map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                title={a.blurb}
                                onClick={() => addActivity(day, a.name)}
                                className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 text-xs text-ink hover:border-[var(--gold-line)] transition-colors"
                              >
                                <Plus className="h-3 w-3 text-gold-deep" />
                                {a.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* STEP 3 — travellers */}
              {step === 3 && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="adults">Adults</Label>
                      <Input
                        id="adults"
                        type="number"
                        min={1}
                        max={40}
                        value={adults}
                        onChange={(e) => setAdults(Number(e.target.value || 0))}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="children">Children</Label>
                      <Input
                        id="children"
                        type="number"
                        min={0}
                        max={20}
                        value={children}
                        onChange={(e) =>
                          setChildren(Number(e.target.value || 0))
                        }
                      />
                    </div>
                  </div>
                  {children > 0 && (
                    <div className="space-y-2">
                      <Label htmlFor="childAges">Children&apos;s ages (optional)</Label>
                      <Input
                        id="childAges"
                        placeholder="e.g. 7, 10"
                        value={childAges}
                        onChange={(e) => setChildAges(e.target.value)}
                      />
                      <p className="text-xs text-muted pt-1">
                        Helps us tailor kid-friendly picks and room configs.
                      </p>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="budget">Budget (₹, optional)</Label>
                    <Input
                      id="budget"
                      type="number"
                      min={0}
                      placeholder="e.g. 250000"
                      value={budget ?? ""}
                      onChange={(e) =>
                        setBudget(
                          e.target.value === "" ? null : Number(e.target.value)
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="notes">Special notes (optional)</Label>
                    <Textarea
                      id="notes"
                      placeholder="Anniversary, vegetarian-only, mobility needs, anything we should know…"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {error && (
          <p className="mt-6 text-sm text-bad animate-fade-in">{error}</p>
        )}

        <div className="mt-10 flex items-center justify-between">
          <Button variant="ghost" onClick={prev} disabled={step === 0 || isPending}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>

          {step < STEPS.length - 1 ? (
            <Button onClick={next} disabled={isPending}>
              Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="accent"
              onClick={submit}
              disabled={isPending}
              className="min-w-[200px]"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Crafting your trip
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate itinerary
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function DayBadge({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gold-soft px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-gold-deep">
      {icon}
      {label}
    </span>
  );
}

function Pills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
      {options.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onChange(t)}
          className={cn(
            "h-11 rounded-[10px] border text-sm transition-all",
            value === t
              ? "border-inkwash bg-inkwash text-[var(--on-dark)] shadow-soft"
              : "border-line bg-paper text-ink hover:border-[var(--gold-line)]"
          )}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

function Stepper({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center justify-center gap-3">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "h-2 rounded-full transition-all",
            i <= current ? "bg-gold-deep w-10" : "bg-line w-2"
          )}
        />
      ))}
    </div>
  );
}
