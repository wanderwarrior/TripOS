"use client";

// The hero's product graphic: a WhatsApp enquiry becomes an AI itinerary,
// then a designed proposal, on a loop. Everything is drawn from the sample
// trip with the real proposal renderer, so the picture is the product.

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, CheckCheck, FileDown, Link2, MessageCircle, Sparkles } from "lucide-react";
import { TemplateThumb, type GalleryData } from "@/components/proposals/template-gallery";
import { SAMPLE_AGENCY, SAMPLE_ITINERARY, SAMPLE_PRICING, SAMPLE_RECIPIENT, SAMPLE_TRIP } from "@/lib/sample-proposal";
import { TEMPLATES, type TemplateId } from "@/lib/templates";

const STEPS = ["Enquiry", "Itinerary", "Proposal"] as const;
const CYCLE: TemplateId[] = ["journey", "postcard", "noir", "expedition", "agenda"];
const STEP_MS = 3600;

export const SAMPLE_DATA: GalleryData = {
  trip: SAMPLE_TRIP,
  itinerary: SAMPLE_ITINERARY,
  pricing: SAMPLE_PRICING,
  agency: SAMPLE_AGENCY,
  recipientName: SAMPLE_RECIPIENT,
  meta: { version: 1, preparedAt: "2027-01-20T00:00:00.000Z", validityDays: 14 },
};

const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

export function HeroStage() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [design, setDesign] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduce || paused) return;
    const t = setInterval(() => {
      setStep((s) => {
        const n = (s + 1) % STEPS.length;
        if (n === 0) setDesign((d) => (d + 1) % CYCLE.length);
        return n;
      });
    }, STEP_MS);
    return () => clearInterval(t);
  }, [reduce, paused]);

  const active = reduce ? 2 : step;
  const template = CYCLE[design];

  return (
    <div
      className="relative mx-auto w-full max-w-6xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Glow under the window */}
      <div aria-hidden className="absolute -inset-x-10 -bottom-10 top-10 -z-10 rounded-[40px] bg-[radial-gradient(60%_60%_at_50%_40%,rgba(227,201,143,0.22),transparent_70%)] blur-2xl" />

      <div className="overflow-hidden rounded-[22px] border border-white/[0.12] bg-[#0d1822]/80 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/5 backdrop-blur-xl">
        {/* Window bar with the step tabs */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="flex gap-1.5" aria-hidden>
            <i className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <i className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <i className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </span>
          <div role="tablist" aria-label="How a trip becomes a proposal" className="mx-auto flex gap-1 rounded-full bg-white/5 p-1">
            {STEPS.map((s, i) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={active === i}
                onClick={() => { setStep(i); setPaused(true); }}
                className={`relative rounded-full px-3 py-1 text-xs font-medium transition-colors sm:px-4 ${active === i ? "text-[#1a1205]" : "text-white/60 hover:text-white"}`}
              >
                {active === i && (
                  <motion.span layoutId="stage-tab" className="absolute inset-0 rounded-full bg-[#e3c98f]" transition={{ type: "spring", stiffness: 400, damping: 34 }} />
                )}
                <span className="relative">{i + 1} · {s}</span>
              </button>
            ))}
          </div>
          <span className="hidden w-[46px] sm:block" aria-hidden />
        </div>

        <div className="grid min-h-[420px] lg:grid-cols-[0.9fr_1fr_1.35fr]">
          <Pane index={0} active={active} title="Enquiry" note="Arrives on WhatsApp">
            <EnquiryPane on={active >= 0} replay={active === 0} />
          </Pane>
          <Pane index={1} active={active} title="Itinerary" note="Drafted by AI, edited by you">
            <ItineraryPane replay={active === 1} done={active > 1} />
          </Pane>
          <Pane index={2} active={active} title="Proposal" note={`${TEMPLATES[template].name} design`} wide>
            <ProposalPane template={template} />
          </Pane>
        </div>
      </div>

      {/* Floating proof chips (desktop) */}
      <FloatChip className="-left-6 bottom-16 hidden xl:flex" delay={0.9}>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1f6b4a]/25 text-[#7fe0b0]"><Check className="h-4 w-4" /></span>
        <span><b className="block text-[13px] text-white">GST invoice ready</b><span className="text-[11px] text-white/55">CGST + SGST split for you</span></span>
      </FloatChip>
      <FloatChip className="-right-8 bottom-24 hidden xl:flex" delay={1.2}>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e3c98f]/20 text-[#e3c98f]">₹</span>
        <span><b className="block text-[13px] text-white">Advance link sent</b><span className="text-[11px] text-white/55">UPI, cards and netbanking</span></span>
      </FloatChip>
    </div>
  );
}

function Pane({ index, active, title, note, wide, children }: { index: number; active: number; title: string; note: string; wide?: boolean; children: React.ReactNode }) {
  const on = active === index;
  return (
    <section
      aria-label={title}
      className={`relative border-white/10 p-4 transition-opacity duration-500 sm:p-5 lg:border-l lg:first:border-l-0 ${on ? "opacity-100" : "lg:opacity-55"} ${on ? "block" : "hidden lg:block"} ${wide ? "bg-white/[0.02]" : ""}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80">
          <span className="mr-1.5 text-[#e3c98f]">0{index + 1}</span>{title}
        </span>
        <span className="truncate text-[11px] text-white/45">{note}</span>
      </div>
      {children}
      {on && <motion.span layoutId="stage-bar" aria-hidden className="absolute inset-x-5 bottom-0 hidden h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#e3c98f] to-transparent lg:block" />}
    </section>
  );
}

function EnquiryPane({ replay }: { on: boolean; replay: boolean }) {
  const [k, setK] = useState(0);
  useEffect(() => { if (replay) setK((x) => x + 1); }, [replay]);
  return (
    <div key={k} className="rounded-2xl bg-[#0b141a] p-3 ring-1 ring-white/5">
      <div className="mb-3 flex items-center gap-2 border-b border-white/5 pb-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25d366]/20 text-[11px] font-semibold text-[#7ee2a8]">AR</span>
        <span className="text-xs text-white/85">Ananya R.<span className="block text-[10px] text-white/40">via WhatsApp</span></span>
        <MessageCircle className="ml-auto h-4 w-4 text-[#25d366]" />
      </div>
      <Bubble delay={0.15}>Hi! We&apos;re planning our honeymoon in Bali, 14 Feb, 7 days for 2. Budget around 3 lakh. Pool villa in Ubud please 🌴</Bubble>
      <Bubble delay={1.1} mine>Lovely! Sending you a full plan shortly.</Bubble>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.8 }} className="mt-2 flex items-center gap-1.5 text-[10px] text-white/40">
        <Sparkles className="h-3 w-3 text-[#e3c98f]" /> Pasted into tripOS as a trip brief
      </motion.div>
    </div>
  );
}

function Bubble({ children, mine, delay }: { children: React.ReactNode; mine?: boolean; delay: number }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={`mb-2 max-w-[88%] rounded-2xl px-3 py-2 text-[12.5px] leading-snug ${mine ? "ml-auto rounded-br-md bg-[#005c4b] text-white" : "rounded-bl-md bg-[#202c33] text-white/90"}`}
    >
      {children}
      <span className="mt-0.5 flex justify-end text-[9px] text-white/45">
        {mine ? <CheckCheck className="h-3 w-3 text-[#53bdeb]" /> : "10:42"}
      </span>
    </motion.p>
  );
}

function ItineraryPane({ replay, done }: { replay: boolean; done: boolean }) {
  const [k, setK] = useState(0);
  useEffect(() => { if (replay) setK((x) => x + 1); }, [replay]);
  const days = SAMPLE_ITINERARY.days;
  return (
    <ol key={k} className="space-y-1.5">
      {days.map((d, i) => (
        <motion.li
          key={i}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: (replay ? 0.12 : 0) + i * (replay ? 0.32 : 0), duration: 0.35 }}
          className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-2"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/[0.08] text-[10px] font-semibold text-[#e3c98f]">{String(i + 1).padStart(2, "0")}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] text-white/90">{d.title}</span>
            <span className="block truncate text-[10px] text-white/45">{d.city} · {d.hotel ?? "Free day"}</span>
          </span>
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: (replay ? 0.4 : 0) + i * (replay ? 0.32 : 0), type: "spring", stiffness: 500, damping: 26 }}
            className={`flex h-4 w-4 items-center justify-center rounded-full ${done || replay ? "bg-[#2f8f63]" : "bg-white/10"}`}
          >
            <Check className="h-2.5 w-2.5 text-white" />
          </motion.span>
        </motion.li>
      ))}
    </ol>
  );
}

function ProposalPane({ template }: { template: TemplateId }) {
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl ring-1 ring-white/10">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={template}
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <TemplateThumb data={SAMPLE_DATA} template={template} />
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[12px] text-white/70">
          <b className="font-semibold text-white">{inr(SAMPLE_PRICING.total)}</b> for 2 · sample
        </span>
        {[
          { icon: MessageCircle, label: "WhatsApp" },
          { icon: FileDown, label: "PDF" },
          { icon: Link2, label: "Link" },
        ].map((a) => (
          <span key={a.label} className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] bg-white/5 px-2.5 py-1 text-[11px] text-white/80">
            <a.icon className="h-3 w-3" /> {a.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function FloatChip({ children, className = "", delay }: { children: React.ReactNode; className?: string; delay: number }) {
  return (
    <motion.div
      aria-hidden
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: [0, -6, 0] }}
      transition={{ opacity: { delay, duration: 0.6 }, y: { delay, duration: 6, repeat: Infinity, ease: "easeInOut" } }}
      className={`absolute z-10 items-center gap-2.5 rounded-2xl border border-white/[0.12] bg-[#101c27]/85 px-3.5 py-2.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl ${className}`}
    >
      {children}
    </motion.div>
  );
}
