"use client";

// Section 5. Supplier PDF → the agency's proposal (Quote Flip). Left: a real
// supplier quote as tripOS shows it (fictional DMC). Right: the cover the
// customer gets, drawn live by the real proposal renderer under the visitor's
// "Your Agency". The steps highlight what happens to each part.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, EyeOff, FileUp, Link2, Palette, Search, Send, Wallet } from "lucide-react";
import { SampleTag } from "./home-ui";

const STEPS = [
  { icon: FileUp, title: "Read", body: "Upload a PDF, a scan or a phone photo. tripOS finds the hotels, days, meals and prices." },
  { icon: Search, title: "Check", body: "Check each detail with the original. If a price is missing, it stays blank. tripOS never guesses." },
  { icon: EyeOff, title: "Hide", body: "Your customer never sees the supplier's name, phone number or net rates." },
  { icon: Wallet, title: "Price", body: "Add your markup. You see your profit. Your customer sees one price." },
  { icon: Palette, title: "Your name", body: "Your agency name, logo and contact details go on the quotation." },
  { icon: Send, title: "Send", body: "Send it as a link, a PDF or on WhatsApp." },
] as const;

// Boxes over the supplier PDF (percent of the image).
const ZONES = {
  header: { top: 21.8, left: 7.5, width: 85.5, height: 7.2 },
  hotels: { top: 47.6, left: 7.5, width: 85.5, height: 10.4 },
  days: { top: 59, left: 7.5, width: 85.5, height: 30.2 },
  cost: { top: 90.4, left: 7.5, width: 85.5, height: 9.6 },
};

function Zone({ z, tone, label, show }: { z: keyof typeof ZONES; tone: "read" | "hide" | "price"; label: string; show: boolean }) {
  const box = ZONES[z];
  const cls =
    tone === "read"
      ? "border-ok bg-ok/10"
      : tone === "hide"
        ? "border-bad bg-[repeating-linear-gradient(135deg,rgba(189,99,84,0.55)_0_6px,rgba(189,99,84,0.35)_6px_12px)]"
        : "border-gold bg-gold/15";
  const chip = tone === "read" ? "bg-ok-ink" : tone === "hide" ? "bg-bad-ink" : "bg-gold-deep";
  return (
    <span
      aria-hidden
      className={`absolute rounded-md border-2 transition-all duration-500 ${cls} ${show ? "opacity-100" : "opacity-0"}`}
      style={{ top: `${box.top}%`, left: `${box.left}%`, width: `${box.width}%`, height: `${box.height}%` }}
    >
      <span className={`absolute -top-2.5 right-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow ${chip}`}>{label}</span>
    </span>
  );
}

export function QuoteFlip() {
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(true);
  const [inView, setInView] = useState(false);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) setAuto(false);
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!auto || !inView) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), 3200);
    return () => clearTimeout(t);
  }, [auto, inView, step]);

  const pick = (n: number) => {
    setAuto(false);
    setStep(n);
  };

  const results = [
    { at: 4, label: "Your agency's name" },
    { at: 3, label: "Your selling price only" },
    { at: 2, label: "No supplier details" },
    { at: 5, label: "Link, PDF or WhatsApp" },
  ];

  return (
    <section ref={root} id="supplier-quotes" aria-labelledby="flip-title" className="scroll-mt-16 bg-paper py-20 md:py-28">
      <span id="designs" aria-hidden className="block -translate-y-24" />
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Supplier PDF to your quotation</p>
          <h2 id="flip-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            Your supplier sends a PDF.<br className="hidden sm:block" /> <span className="italic text-gold-deep">Your customer sees your name.</span>
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">
            Upload your DMC or hotel quote. tripOS makes it your own quotation, with your logo and your price. The supplier's name and rates are hidden.
          </p>
        </div>

        <div className="mt-12 grid items-start gap-8 lg:grid-cols-[1fr_0.85fr_1.05fr] lg:gap-8">
          {/* the supplier's PDF */}
          <figure>
            <figcaption className="mb-3 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">From your supplier</span>
              <span className="text-[12px] text-muted">Private</span>
            </figcaption>
            <div className="relative mx-auto max-w-[420px] overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP with srcset; no paid image optimisation */}
              <img
                src="/media/home/shots/pdf-900.webp"
                srcSet="/media/home/shots/pdf-540.webp 540w, /media/home/shots/pdf-900.webp 900w"
                sizes="(min-width: 1024px) 360px, 92vw"
                width={900}
                height={1072}
                alt="A supplier's Kerala quotation PDF: their company name and contacts at the top, hotels, a day-by-day plan and net prices"
                loading="lazy"
                decoding="async"
                className="block h-auto w-full"
              />
              <Zone z="hotels" tone="read" label="Hotels found" show={step === 0 || step === 1} />
              <Zone z="days" tone="read" label={step === 1 ? "Checked" : "5 days found"} show={step === 0 || step === 1} />
              <Zone z="cost" tone={step === 3 ? "price" : step === 2 ? "hide" : "read"} label={step === 3 ? "Your cost, private" : step === 2 ? "Net rates hidden" : "Prices found"} show={step <= 3} />
              <Zone z="header" tone="hide" label="Supplier hidden" show={step >= 2} />
            </div>
            <div className="mt-2.5 flex justify-center">
              <SampleTag>Real tripOS screen · fictional supplier</SampleTag>
            </div>
          </figure>

          {/* steps */}
          <ol className="space-y-1.5 self-center" aria-label="What tripOS does with the PDF">
            {STEPS.map((s, n) => {
              const on = n === step;
              return (
                <li key={s.title}>
                  <button
                    type="button"
                    onClick={() => pick(n)}
                    aria-current={on ? "step" : undefined}
                    className={`flex w-full items-start gap-3 rounded-2xl px-3.5 py-2.5 text-left transition lg:py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${on ? "bg-ink text-[var(--on-dark)] shadow-lift" : "hover:bg-ink/[0.04]"}`}
                  >
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${on ? "bg-[#e3c98f] text-[#1a1205]" : n < step ? "bg-ok-soft text-ok-ink" : "bg-ink/[0.06] text-ink"}`}>
                      {n < step ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                    </span>
                    <span>
                      <span className="block text-[15px] font-semibold">{n + 1}. {s.title}</span>
                      {/* Phones show only the open step's text, held at three lines so the proposal below doesn't jump as the steps advance. */}
                      <span className={`mt-0.5 text-[13.5px] leading-snug lg:block lg:min-h-0 ${on ? "block min-h-[4.125em] text-white/75" : "hidden text-muted"}`}>{s.body}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          {/* the customer's proposal */}
          <figure>
            <figcaption className="mb-3 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">To your customer</span>
              <span className="text-[12px] text-muted">Your name</span>
            </figcaption>
            <div className={`relative overflow-hidden rounded-2xl shadow-lift ring-2 transition-colors duration-500 ${step === 4 ? "ring-gold" : "ring-transparent"}`}>
              {/* A still of the real Journey cover (sample data, "Your Agency"). A live render would
                  add the template's own <h1> to this page and pop in after hydration. */}
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP with srcset; no paid image optimisation */}
              <img
                src="/media/home/shots/flip-cover-700.webp"
                srcSet="/media/home/shots/flip-cover-700.webp 700w, /media/home/shots/flip-cover-1400.webp 1400w"
                sizes="(min-width: 1024px) 380px, (min-width: 768px) 720px, 92vw"
                width={1400}
                height={986}
                loading="lazy"
                decoding="async"
                alt="Proposal cover for a Kerala trip, branded Your Agency, with a route map of Munnar, Thekkady, Alleppey and Kochi"
                className="block h-auto w-full"
              />
              <div className={`absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3 rounded-xl bg-white/95 px-3.5 py-2.5 shadow-lift transition-all duration-500 ${step >= 3 ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
                <span className="text-[12.5px] text-muted">Standard, for 3 travellers</span>
                <span className="font-display text-xl tabular-nums text-ink">₹55,500</span>
              </div>
              <span className={`absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-2.5 py-1 text-[11.5px] font-semibold text-white shadow transition-all duration-500 ${step === 5 ? "opacity-100" : "opacity-0"}`}>
                <Link2 className="h-3.5 w-3.5" /> Shared on WhatsApp
              </span>
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-2">
              {results.map((r) => {
                const done = step >= r.at;
                return (
                  <li key={r.label} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] ring-1 transition-colors duration-500 ${done ? "bg-ok-soft text-ok-ink ring-ok/30" : "bg-paper-2 text-muted ring-line"}`}>
                    <Check className={`h-4 w-4 shrink-0 ${done ? "" : "opacity-30"}`} /> {r.label}
                  </li>
                );
              })}
            </ul>
            <div className="mt-2.5 flex justify-center">
              <SampleTag>Real tripOS design · sample data</SampleTag>
            </div>
          </figure>
        </div>

        <p className="mx-auto mt-10 max-w-2xl text-center text-[14px] text-muted">
          Works with PDFs, scans, phone photos and text from email or WhatsApp.{" "}
          <Link href="/supplier-quote-to-proposal" className="font-medium text-ink underline decoration-[var(--gold-line)] underline-offset-4 hover:decoration-ink">More about supplier quotes</Link>
        </p>
      </div>
    </section>
  );
}
