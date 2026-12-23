"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Gem,
  Globe2,
  Heart,
  Landmark,
  Minus,
  Mountain,
  Plane,
  Plus,
  Sparkles,
  Sun,
  Users,
  Wallet,
  Flame,
  MapPin,
} from "lucide-react";
import { Logo } from "@/components/brand";
import { cn } from "@/lib/utils";
import { takeBrief } from "@/lib/preview-brief";
import {
  MARKETS,
  ONBOARDED_COOKIE,
  SAMPLE_ENQUIRIES,
  ONBOARDING_ANSWERS_KEY,
  SPECIALITIES,
  TRAVEL_STYLES,
  VOLUMES,
  buildFirstTrip,
  defaultStyle,
  suggestedDestinations,
  type Market,
  type Speciality,
  type TravelStyle,
  type Volume,
} from "@/lib/onboarding";
import { createTripAction, createTripFromBriefAction } from "@/server/actions/trips";
import { shareOnboardingAnswersAction } from "@/server/actions/onboarding";
import { BuildingItinerary } from "./building-itinerary";
import { errorMessage, isNewVersionError } from "@/lib/action-error";

type Step = "market" | "specialities" | "volume" | "trip" | "building";
const QUESTION_STEPS: Step[] = ["market", "specialities", "volume", "trip"];

const MARKET_ICON: Record<Market, typeof Plane> = {
  domestic: Landmark,
  international: Plane,
  both: Globe2,
};

const SPECIALITY_ICON: Record<Speciality, typeof Plane> = {
  honeymoon: Heart,
  family: Users,
  luxury: Gem,
  adventure: Mountain,
  pilgrimage: Flame,
  groups: Briefcase,
  weekend: Sun,
  budget: Wallet,
};

function markOnboarded() {
  document.cookie = `${ONBOARDED_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

export function WelcomeFlow({
  firstName,
  agencyName,
}: {
  firstName: string | null;
  agencyName: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("market");
  const [market, setMarket] = useState<Market | null>(null);
  const [specialities, setSpecialities] = useState<Speciality[]>([]);
  const [volume, setVolume] = useState<Volume | null>(null);
  const [destination, setDestination] = useState("");
  const [nights, setNights] = useState(5);
  const [travellers, setTravellers] = useState(2);
  const [style, setStyle] = useState<TravelStyle | null>(null);
  const [brief, setBrief] = useState("");
  const [useBrief, setUseBrief] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // A brief typed on the homepage before signing up carries over.
  useEffect(() => {
    const draft = takeBrief();
    if (draft) {
      setBrief(draft);
      setUseBrief(true);
    }
  }, []);

  const suggestions = useMemo(() => suggestedDestinations(market), [market]);
  const chosenStyle = style ?? defaultStyle(specialities);
  const stepIndex = Math.max(0, QUESTION_STEPS.indexOf(step));

  const answers = useCallback(
    () => ({ market, specialities, volume }),
    [market, specialities, volume]
  );

  const finishQuestions = useCallback(
    (v: Volume | null) => {
      try {
        localStorage.setItem(
          ONBOARDING_ANSWERS_KEY,
          JSON.stringify({ market, specialities, volume: v, at: Date.now() })
        );
      } catch {
        /* storage may be off */
      }
      // Best-effort; never block the flow on it.
      void shareOnboardingAnswersAction({ market, specialities, volume: v }).catch(() => {});
      setStep("trip");
    },
    [market, specialities]
  );

  const back = useCallback(() => {
    setError(null);
    const i = QUESTION_STEPS.indexOf(step);
    if (i > 0) setStep(QUESTION_STEPS[i - 1]);
  }, [step]);

  function skip() {
    markOnboarded();
    try {
      localStorage.setItem(ONBOARDING_ANSWERS_KEY, JSON.stringify({ ...answers(), skipped: true, at: Date.now() }));
    } catch {
      /* ignore */
    }
    router.push("/dashboard");
  }

  function build() {
    setError(null);
    if (useBrief) {
      if (brief.trim().length < 20) {
        setError("Add a bit more detail: at least a destination and the number of nights.");
        return;
      }
    } else if (destination.trim().length < 2) {
      setError("Pick a destination or type one in.");
      return;
    }
    markOnboarded();
    setStep("building");
    startTransition(async () => {
      try {
        if (useBrief) {
          await createTripFromBriefAction({ brief: brief.trim(), onboarding: true });
        } else {
          await createTripAction(
            buildFirstTrip({
              destination,
              nights,
              travellers,
              style: chosenStyle,
              specialities,
            })
          );
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Something went wrong.";
        if (msg.includes("NEXT_REDIRECT")) throw e;
        // After a deploy, trying again can't work until the page reloads: say so.
        setError(isNewVersionError(e) ? errorMessage(e, "") : "We couldn’t build that one. Please try again in a moment.");
        setStep("trip");
      }
    });
  }

  // Number keys answer single-choice questions; Enter continues.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (step === "market" && n >= 1 && n <= MARKETS.length) {
        setMarket(MARKETS[n - 1].id);
        setStep("specialities");
      } else if (step === "volume" && n >= 1 && n <= VOLUMES.length) {
        setVolume(VOLUMES[n - 1].id);
        finishQuestions(VOLUMES[n - 1].id);
      } else if (step === "specialities" && e.key === "Enter") {
        setStep("volume");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, finishQuestions]);

  return (
    <div className="theme-dark welcome-root relative min-h-dvh overflow-hidden bg-canvas text-ink">
      <div aria-hidden className="welcome-aurora" />
      <div aria-hidden className="welcome-grid" />

      <header className="relative z-10 mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-5 md:px-8">
        <Logo size={26} wordClassName="text-[18px] text-[var(--on-dark)]" />
        {step !== "building" ? (
          <button
            type="button"
            onClick={skip}
            className="text-sm text-muted transition-colors hover:text-ink"
          >
            Skip for now
          </button>
        ) : null}
      </header>

      {step !== "building" ? (
        <div className="relative z-10 mx-auto max-w-2xl px-5 md:px-8">
          <div
            className="flex items-center gap-1.5"
            role="progressbar"
            aria-label="Setup progress"
            aria-valuemin={1}
            aria-valuemax={QUESTION_STEPS.length}
            aria-valuenow={stepIndex + 1}
          >
            {QUESTION_STEPS.map((s, i) => (
              <span
                key={s}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors duration-500",
                  i <= stepIndex ? "bg-gold" : "bg-line"
                )}
              />
            ))}
          </div>
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-faint">
            Step {stepIndex + 1} of {QUESTION_STEPS.length}
          </p>
        </div>
      ) : null}

      <main className="relative z-10 mx-auto max-w-2xl px-5 pb-20 pt-[6vh] md:px-8">
        <div key={step} className="wl-step">
          {step === "market" ? (
            <Question
              eyebrow={`Welcome to tripOS${firstName ? `, ${firstName}` : ""}`}
              title="Where do your travellers go?"
              sub="Three quick questions, then we build your first itinerary together. It takes about a minute."
            >
              <div className="grid gap-3 sm:grid-cols-3">
                {MARKETS.map((m, i) => {
                  const Icon = MARKET_ICON[m.id];
                  return (
                    <OptionCard
                      key={m.id}
                      index={i + 1}
                      selected={market === m.id}
                      onClick={() => {
                        setMarket(m.id);
                        setStep("specialities");
                      }}
                      icon={<Icon className="h-5 w-5" />}
                      label={m.label}
                      hint={m.hint}
                    />
                  );
                })}
              </div>
            </Question>
          ) : null}

          {step === "specialities" ? (
            <Question
              title="What do you sell most?"
              sub="Pick all that apply. Your first itinerary is tuned to it."
            >
              <div className="flex flex-wrap gap-2.5">
                {SPECIALITIES.map((s) => {
                  const Icon = SPECIALITY_ICON[s.id];
                  const on = specialities.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setSpecialities((prev) =>
                          on ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                        )
                      }
                      className={cn(
                        "wl-chip inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm transition-all",
                        on
                          ? "border-gold bg-gold/15 text-ink shadow-[0_0_0_3px_rgb(var(--c-gold)/0.15)]"
                          : "border-line bg-paper/60 text-ink-2 hover:border-[var(--gold-line)] hover:text-ink"
                      )}
                    >
                      {on ? <Check className="h-4 w-4 text-gold" /> : <Icon className="h-4 w-4 text-muted" />}
                      {s.label}
                    </button>
                  );
                })}
              </div>
              <StepNav onBack={back}>
                <PrimaryButton onClick={() => setStep("volume")}>
                  {specialities.length ? "Continue" : "Skip this"}
                  <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              </StepNav>
            </Question>
          ) : null}

          {step === "volume" ? (
            <Question
              title="How many enquiries a month?"
              sub="A rough number is fine."
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {VOLUMES.map((v, i) => (
                  <OptionCard
                    key={v.id}
                    index={i + 1}
                    selected={volume === v.id}
                    onClick={() => {
                      setVolume(v.id);
                      finishQuestions(v.id);
                    }}
                    label={v.label}
                    hint={v.hint}
                  />
                ))}
              </div>
              <StepNav onBack={back} />
            </Question>
          ) : null}

          {step === "trip" ? (
            <Question
              eyebrow="Your first itinerary"
              title={useBrief ? "Build the trip you described" : "Where is the next trip going?"}
              sub={
                useBrief
                  ? "This is the brief you typed on our homepage. Edit it if you like."
                  : "Pick a destination your clients ask for. You can edit every day afterwards."
              }
            >
              {useBrief ? (
                <div>
                  <label htmlFor="wl-brief" className="sr-only">
                    Trip brief
                  </label>
                  <textarea
                    id="wl-brief"
                    rows={5}
                    maxLength={4000}
                    value={brief}
                    onChange={(e) => {
                      setBrief(e.target.value);
                      setError(null);
                    }}
                    className="w-full rounded-xl border border-line bg-paper/70 p-4 text-[15px] leading-relaxed text-ink outline-none backdrop-blur-md transition-colors focus:border-gold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setUseBrief(false);
                      setError(null);
                    }}
                    className="mt-3 text-sm text-muted underline underline-offset-4 hover:text-ink"
                  >
                    Start from a destination instead
                  </button>
                  <SampleEnquiries
                    onPick={(t) => {
                      setBrief(t);
                      setError(null);
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-7">
                  <div>
                    <label htmlFor="wl-dest" className="sr-only">
                      Destination
                    </label>
                    <div className="flex items-center gap-3 border-b border-line pb-2 transition-colors focus-within:border-gold">
                      <MapPin className="h-6 w-6 shrink-0 text-gold" />
                      <input
                        id="wl-dest"
                        autoFocus
                        value={destination}
                        maxLength={80}
                        onChange={(e) => {
                          setDestination(e.target.value);
                          setError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") build();
                        }}
                        placeholder="e.g. Bali"
                        autoComplete="off"
                        className="w-full bg-transparent font-display text-3xl text-ink outline-none placeholder:text-faint md:text-4xl"
                      />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {suggestions.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setDestination(d);
                            setError(null);
                          }}
                          aria-pressed={destination === d}
                          className={cn(
                            "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                            destination === d
                              ? "border-gold bg-gold/15 text-ink"
                              : "border-line bg-paper/50 text-ink-2 hover:border-[var(--gold-line)] hover:text-ink"
                          )}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Stepper label="Nights" value={nights} min={1} max={29} onChange={setNights} />
                    <Stepper label="Travellers" value={travellers} min={1} max={40} onChange={setTravellers} />
                  </div>

                  <div>
                    <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-muted">
                      Style
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TRAVEL_STYLES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          aria-pressed={chosenStyle === s}
                          onClick={() => setStyle(s)}
                          className={cn(
                            "rounded-xl border px-3 py-2.5 text-sm transition-all",
                            chosenStyle === s
                              ? "border-gold bg-gold/15 text-ink"
                              : "border-line bg-paper/50 text-ink-2 hover:border-[var(--gold-line)]"
                          )}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {brief ? (
                    <button
                      type="button"
                      onClick={() => {
                      setUseBrief(true);
                      setError(null);
                    }}
                      className="text-sm text-muted underline underline-offset-4 hover:text-ink"
                    >
                      Use the brief from the homepage instead
                    </button>
                  ) : (
                    <div className="rounded-xl border border-line bg-paper/40 p-4">
                      <p className="text-sm text-ink">Got a client&rsquo;s WhatsApp message? Paste it and we&rsquo;ll plan from it.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setUseBrief(true);
                          setError(null);
                        }}
                        className="mt-2 text-sm text-gold underline underline-offset-4 hover:text-ink"
                      >
                        Paste an enquiry
                      </button>
                      <SampleEnquiries
                        onPick={(t) => {
                          setBrief(t);
                          setUseBrief(true);
                          setError(null);
                        }}
                      />
                    </div>
                  )}
                  <p className="text-sm text-muted">
                    Have a supplier&rsquo;s quote PDF?{" "}
                    <Link
                      href="/imports/new"
                      onClick={markOnboarded}
                      className="text-ink underline underline-offset-4 hover:text-gold"
                    >
                      Turn it into your branded proposal instead
                    </Link>
                  </p>
                </div>
              )}

              {error ? (
                <p role="alert" className="mt-5 text-sm text-bad-ink">
                  {error}
                </p>
              ) : null}

              <StepNav onBack={back}>
                <PrimaryButton onClick={build} disabled={isPending}>
                  <Sparkles className="h-4 w-4" />
                  Build my itinerary
                </PrimaryButton>
              </StepNav>
              <p className="mt-4 text-right text-xs text-faint">
                Usually ready in under a minute. It goes into {agencyName}&rsquo;s workspace.
              </p>
            </Question>
          ) : null}

          {step === "building" ? (
            <BuildingItinerary
              destination={useBrief ? null : destination.trim()}
              nights={useBrief ? null : nights}
              travellers={useBrief ? null : travellers}
            />
          ) : null}
        </div>
      </main>
    </div>
  );
}

function Question({
  eyebrow,
  title,
  sub,
  children,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      {eyebrow ? <p className="tc-eyebrow gold mb-3">{eyebrow}</p> : null}
      <h1 className="font-display text-[34px] leading-[1.08] tracking-[-0.01em] text-ink md:text-[46px]">
        {title}
      </h1>
      {sub ? <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">{sub}</p> : null}
      <div className="mt-8">{children}</div>
    </section>
  );
}

function OptionCard({
  index,
  selected,
  onClick,
  icon,
  label,
  hint,
}: {
  index: number;
  selected: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "wl-card group relative flex w-full flex-col items-start gap-3 rounded-2xl border p-5 text-left transition-all duration-200",
        selected
          ? "border-gold bg-gold/10"
          : "border-line bg-paper/60 backdrop-blur-md hover:-translate-y-0.5 hover:border-[var(--gold-line)] hover:bg-paper/80"
      )}
    >
      <span aria-hidden className="absolute right-4 top-4 hidden h-5 min-w-5 sm:inline-flex items-center justify-center rounded-[5px] border border-line px-1 font-mono text-[10px] text-faint">
        {index}
      </span>
      {icon ? (
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gold/15 text-gold">
          {icon}
        </span>
      ) : null}
      <span>
        <span className="block text-[17px] font-medium text-ink">{label}</span>
        <span className="mt-1 block text-[13px] text-muted">{hint}</span>
      </span>
    </button>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-paper/50 px-4 py-3 backdrop-blur-md">
      <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted">{label}</span>
      <span className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-2 transition-colors hover:border-gold disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-6 text-center font-display text-xl tabular-nums text-ink" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-2 transition-colors hover:border-gold disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </span>
    </div>
  );
}

function StepNav({ onBack, children }: { onBack: () => void; children?: React.ReactNode }) {
  return (
    <div className="mt-10 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>
      {children}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="wl-cta inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium text-[#0c1620] transition-all disabled:opacity-60"
    >
      {children}
    </button>
  );
}

function SampleEnquiries({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="mt-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-faint">Or try a sample enquiry</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {SAMPLE_ENQUIRIES.map((e) => (
          <button
            key={e.label}
            type="button"
            onClick={() => onPick(e.text)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper/50 px-3 py-1.5 text-sm text-ink-2 transition-colors hover:border-[var(--gold-line)] hover:text-ink"
          >
            <span className="rounded bg-line/60 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">Sample</span>
            {e.label}
          </button>
        ))}
      </div>
    </div>
  );
}
